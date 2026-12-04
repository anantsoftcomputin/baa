#!/usr/bin/env python3
"""Assign website ₹4,130 membership numbers chronologically; dry-run by default.

Uses an existing gcloud account, never prints credentials, and commits the member
updates, sequence counter and private audit record in one Firestore transaction.
"""
import argparse
import datetime as dt
import json
from pathlib import Path
import subprocess
import urllib.error
import urllib.request


def decode(field):
    if "integerValue" in field:
        return int(field["integerValue"])
    if "doubleValue" in field:
        return field["doubleValue"]
    if "mapValue" in field:
        return {k: decode(v) for k, v in field["mapValue"].get("fields", {}).items()}
    if "arrayValue" in field:
        return [decode(v) for v in field["arrayValue"].get("values", [])]
    return next(iter(field.values()), None)


def documents(raw):
    return {d["name"].rsplit("/", 1)[1]: {k: decode(v) for k, v in d.get("fields", {}).items()} for d in raw}


def build_plan(snapshot):
    users = documents(snapshot["users"])
    orders = documents(snapshot["paymentOrders"])
    payments = documents(snapshot["payments"])
    paid = []
    for payment_id, payment in payments.items():
        if not (payment.get("purpose") == "membership" and payment.get("status") == "completed"
                and payment.get("environment", "production") == "production" and payment.get("amount") == 4130):
            continue
        order = orders.get(payment.get("orderId"), {})
        if not (order.get("status") == "paid" and order.get("purpose") == "membership"
                and order.get("amount") == 4130 and order.get("userId") == payment.get("userId")
                and order.get("paymentId") == payment_id and order.get("environment", "production") == "production"
                and payment.get("currency") == "INR" and order.get("currency") == "INR"):
            raise ValueError(f"Payment/order mismatch: {payment_id}")
        user_id = payment["userId"]
        if user_id not in users:
            raise ValueError(f"Missing member profile: {user_id}")
        timestamp = payment.get("createdAt") or order.get("paidAt")
        date = dt.datetime.fromisoformat(timestamp.replace("Z", "+00:00"))
        if date.tzinfo is None:
            raise ValueError(f"Missing timezone: {payment_id}")
        paid.append((date, payment_id, user_id, timestamp))
    plan, seen = [], set()
    for _, payment_id, user_id, timestamp in sorted(paid):
        if user_id in seen:
            continue
        seen.add(user_id)
        user = users[user_id]
        old = user.get("membership_number")
        if old and (user.get("membership_source") == "legacy_register" or not old.startswith("LM-") or not old[3:].isdigit() or int(old[3:]) < 1001):
            raise ValueError(f"Member has a legacy or unrecognized LM number: {user_id}")
        plan.append({"userId": user_id, "name": user.get("username", ""), "paymentId": payment_id,
                     "paidAt": timestamp, "previousNumber": old, "membershipNumber": f"LM-{1001 + len(plan)}"})
    assigned = {row["membershipNumber"] for row in plan}
    for uid, user in users.items():
        if uid not in seen and user.get("membership_number") in assigned:
            raise ValueError(f"Target LM number belongs to another member: {uid}")
    for number in documents(snapshot["legacyMembers"]):
        if number in assigned:
            raise ValueError(f"Target LM number exists in legacy register: {number}")
    for invoice in documents(snapshot["invoices"]).values():
        target = next((p for p in plan if p["userId"] == invoice.get("userId")), None)
        if target and invoice.get("membershipNumber") and invoice["membershipNumber"] != target["membershipNumber"]:
            raise ValueError("An issued invoice contains a conflicting LM number; review before renumbering.")
    return plan


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project", required=True)
    parser.add_argument("--account", required=True)
    parser.add_argument("--audit-file", required=True, help="Local JSON backup and assignment report")
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    token = subprocess.check_output(["gcloud", "auth", "print-access-token", f"--account={args.account}"], text=True).strip()
    root = f"projects/{args.project}/databases/(default)/documents"
    base = f"https://firestore.googleapis.com/v1/{root}"

    def call(suffix, body):
        request = urllib.request.Request(base + suffix, data=json.dumps(body).encode(), headers={
            "Authorization": "Bearer " + token, "x-goog-user-project": args.project, "Content-Type": "application/json"})
        with urllib.request.urlopen(request, timeout=60) as response:
            return json.load(response)

    transaction = call(":beginTransaction", {"options": {"readWrite": {}}})["transaction"]
    committed = False
    try:
        snapshot = {}
        for name in ["payments", "paymentOrders", "users", "legacyMembers", "invoices", "counters"]:
            response = call(":runQuery", {"transaction": transaction, "structuredQuery": {"from": [{"collectionId": name}]}})
            snapshot[name] = [row["document"] for row in response if "document" in row]
        plan = build_plan(snapshot)
        if not plan:
            raise ValueError("No matching completed payments; no updates made.")
        last = max([1000 + len(plan)] + [int(u["membership_number"][3:]) for u in documents(snapshot["users"]).values()
                   if isinstance(u.get("membership_number"), str) and u["membership_number"].startswith("LM-") and u["membership_number"][3:].isdigit()])
        counters = documents(snapshot["counters"])
        last = max(last, counters.get("lifetimeMembership", {}).get("lastNumber", 1000))
        report = {"project": args.project, "actor": args.account, "plan": plan, "lastNumber": last, "before": snapshot}
        path = Path(args.audit_file)
        # Refuse to overwrite a previous backup.
        with path.open("x", encoding="utf-8") as output:
            path.chmod(0o600)
            json.dump(report, output, indent=2)
        print(json.dumps({"apply": args.apply, "plan": plan, "lastNumber": last}, indent=2))
        if not args.apply:
            return
        writes = []
        for row in plan:
            if row["previousNumber"] == row["membershipNumber"]:
                continue
            fields = {"membership_number": {"stringValue": row["membershipNumber"]}, "membership_source": {"stringValue": "website_payment"}}
            writes.append({"update": {"name": f'{root}/users/{row["userId"]}', "fields": fields},
                           "updateMask": {"fieldPaths": list(fields)},
                           "currentDocument": {"exists": True},
                           "updateTransforms": [{"fieldPath": "membership_number_assigned_at", "setToServerValue": "REQUEST_TIME"}]})
        writes.append({"update": {"name": f"{root}/counters/lifetimeMembership", "fields": {"lastNumber": {"integerValue": str(last)}}}, "updateMask": {"fieldPaths": ["lastNumber"]}})
        audit_id = "paid-4130-" + dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%S%f")
        writes.append({"update": {"name": f"{root}/membershipNumberMigrations/{audit_id}", "fields": {
            "actor": {"stringValue": args.account}, "assignments": {"stringValue": json.dumps(plan)},
            "lastNumber": {"integerValue": str(last)}, "amount": {"integerValue": "4130"}}},
            "currentDocument": {"exists": False}, "updateTransforms": [{"fieldPath": "createdAt", "setToServerValue": "REQUEST_TIME"}]})
        call(":commit", {"transaction": transaction, "writes": writes})
        committed = True
        print(f"Committed {len(plan)} assignments atomically. Audit: membershipNumberMigrations/{audit_id}")
    finally:
        if not committed:
            call(":rollback", {"transaction": transaction})


if __name__ == "__main__":
    main()
