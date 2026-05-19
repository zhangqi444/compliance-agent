#!/usr/bin/env bash
# Patch SF's customer-editable IAM permissions slot (SecureframeAdditionalPermissions)
# to add a missing AWS action that SF needs.
#
# WHY: SF deploys SecureframeOrgRole-<id> via CloudFormation StackSet to every
# AWS account it monitors. The role has two policies attached:
#   - SecurityAudit (AWS-managed, the base read policy)
#   - SecureframeAdditionalPermissions (inline, customer-editable slot — what
#     this script edits)
#
# When SF needs a permission that's not in either policy, you get errors like:
#   AccessDeniedException: User: arn:aws:sts::<ACCOUNT>:assumed-role/
#   SecureframeOrgRole-<ID>/aws-go-sdk-<NUM> is not authorized to perform:
#   <ACTION> on resource: <ARN>
#
# This script adds one action to the SecureframeAdditionalPermissions inline
# policy. Idempotent: if the action already exists, it's a no-op.
#
# Usage:
#   ./patch-permissions-slot.sh --profile <aws-profile> --action <action> \
#     [--role-name SecureframeOrgRole-<id>] [--region us-west-2]
#
# Examples:
#   # Add kms:GetKeyRotationStatus to bota-dev (account 623381632862)
#   ./patch-permissions-slot.sh --profile bota-dev --action kms:GetKeyRotationStatus
#
#   # Add to a different role (older SF customers had different role IDs)
#   ./patch-permissions-slot.sh --profile bota-prod --action s3:GetBucketLogging \
#     --role-name SecureframeOrgRole-abcd1234
#
# Limits:
#   - One action per invocation. Run multiple times if you need several.
#   - Operates on one account at a time (one profile). For fleet-wide updates
#     across many accounts in an AWS Organization, prefer redeploying SF's
#     CloudFormation StackSet from their portal (cleaner, less drift).
#   - Will refuse to run unless you confirm via --yes.

set -euo pipefail

# ── Parse args ─────────────────────────────────────────────────────────────
PROFILE=""
ACTION=""
ROLE_NAME=""
REGION="us-west-2"
CONFIRM=0

while [ $# -gt 0 ]; do
  case "$1" in
    --profile)    PROFILE="$2"; shift 2 ;;
    --action)     ACTION="$2"; shift 2 ;;
    --role-name)  ROLE_NAME="$2"; shift 2 ;;
    --region)     REGION="$2"; shift 2 ;;
    --yes)        CONFIRM=1; shift ;;
    -h|--help)
      sed -n '2,/^[^#]/{ /^#/s/^# \{0,1\}//p; }' "$0"
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 1
      ;;
  esac
done

if [ -z "$PROFILE" ] || [ -z "$ACTION" ]; then
  echo "Usage: $0 --profile <aws-profile> --action <action> [--role-name <name>] [--region <region>] [--yes]" >&2
  exit 1
fi

# ── Find the SF role if not explicitly named ───────────────────────────────
if [ -z "$ROLE_NAME" ]; then
  ROLE_NAME=$(AWS_PROFILE="$PROFILE" AWS_REGION="$REGION" \
    aws iam list-roles --query 'Roles[?starts_with(RoleName, `SecureframeOrgRole`)].RoleName' \
    --output text 2>/dev/null | head -1)
  if [ -z "$ROLE_NAME" ]; then
    echo "ERROR: no SecureframeOrgRole-* role found in this account. Pass --role-name explicitly." >&2
    exit 1
  fi
  echo "[info] auto-detected role: $ROLE_NAME"
fi

# ── Read current policy ────────────────────────────────────────────────────
CURRENT_JSON=$(AWS_PROFILE="$PROFILE" AWS_REGION="$REGION" \
  aws iam get-role-policy \
    --role-name "$ROLE_NAME" \
    --policy-name SecureframeAdditionalPermissions \
    --query 'PolicyDocument' --output json 2>&1)

if echo "$CURRENT_JSON" | grep -q "NoSuchEntity\|error"; then
  echo "ERROR: could not read SecureframeAdditionalPermissions policy on role $ROLE_NAME" >&2
  echo "$CURRENT_JSON" >&2
  exit 1
fi

# Idempotence check
if echo "$CURRENT_JSON" | grep -q "\"$ACTION\""; then
  echo "[ok] $ACTION is already in the policy. No-op."
  exit 0
fi

# ── Compute new policy (insert action, alphabetically sorted) ──────────────
TMP=$(mktemp -t patch-sf-perms.XXXXXX.json)
trap "rm -f $TMP" EXIT

echo "$CURRENT_JSON" | python3 -c "
import json, sys
doc = json.loads(sys.stdin.read())
stmt = doc['Statement'][0]  # Single-statement policy by SF convention
actions = stmt['Action'] if isinstance(stmt['Action'], list) else [stmt['Action']]
actions.append('$ACTION')
actions = sorted(set(actions))
stmt['Action'] = actions
print(json.dumps(doc, indent=4))
" > "$TMP"

echo ""
echo "=== Diff (action being added) ==="
echo "+ $ACTION"
echo ""
echo "=== New policy ($(wc -l < "$TMP") lines) ==="
cat "$TMP"
echo ""

# ── Confirm + apply ─────────────────────────────────────────────────────────
if [ "$CONFIRM" -eq 0 ]; then
  echo "(Dry run. Re-run with --yes to apply.)"
  exit 0
fi

echo "=== Applying ==="
AWS_PROFILE="$PROFILE" AWS_REGION="$REGION" aws iam put-role-policy \
  --role-name "$ROLE_NAME" \
  --policy-name SecureframeAdditionalPermissions \
  --policy-document "file://$TMP"

echo "=== Verifying ==="
AWS_PROFILE="$PROFILE" AWS_REGION="$REGION" aws iam get-role-policy \
  --role-name "$ROLE_NAME" \
  --policy-name SecureframeAdditionalPermissions \
  --query "PolicyDocument.Statement[0].Action[?contains(@, '$ACTION')]" --output json

echo ""
echo "[ok] Patched. Allow ~2 min for IAM propagation, then re-trigger AWS sync in SF."
