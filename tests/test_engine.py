import pytest

from rules_engine import (CONFIG, FLAG_TID, REJECT_FLAGS, STATUS_APPROVED, STATUS_NEED_INFO, STATUS_RETURNED,
                          STATUS_REJECTED, TID, evaluate_application, find_missing)
from templates_data import BUILTIN

BASE = {"customer_age": 30, "profession": "job_holder", "mrp": 40000, "tx_1_month": 5000, "stmt_calendar_months_covered": 1}


def keys(res, kind=None):
    return [r["key"] for r in res["reasons"] if kind is None or r["kind"] == kind]


def ev(**kw):
    d = dict(BASE); d.update(kw)
    return evaluate_application(d)


# ---------------------------------------------------------------- SOP: 2,000 rule (cash-in OR cash-out, margin 60)
@pytest.mark.parametrize("amount,ok", [(2000, True), (1940, True), (1939, False), (1500, False), (5000, True)])
def test_best_month_threshold_with_60_taka_margin(amount, ok):
    r = ev(tx_1_month=amount)
    assert ("tx_month" not in keys(r)) is ok
    assert r["status"] == (STATUS_APPROVED if ok else STATUS_RETURNED)


def test_margin_is_60_not_100():
    assert CONFIG["money_tolerance"] == 60
    assert "tx_month" in keys(ev(tx_1_month=1900))     # 100 short is NOT accepted any more


def test_three_month_total_no_longer_rescues_a_low_best_month():
    """Old code used 3-month total / 3 as a floor (cash-in + cash-out added). SOP says each direction alone."""
    r = ev(tx_1_month=1500, tx_3_month=9000)
    assert "tx_month" in keys(r)
    assert r["status"] == STATUS_RETURNED


def test_tx3_alone_does_not_satisfy_the_month_rule():
    r = evaluate_application({"customer_age": 30, "profession": "job_holder", "mrp": 40000, "tx_3_month": 90000})
    assert "tx_month" not in keys(r)           # nothing to judge yet ...
    assert any(m[0] == "tx_1_month" for m in r["missing"])   # ... so it asks for the best month
    assert r["status"] == STATUS_NEED_INFO


def test_transaction_threshold_has_no_fast_track_tier():
    low = ev(tx_1_month=5000)
    high = ev(tx_1_month=9000)
    assert "fast_track" not in low and "fast_track" not in high
    assert low["status"] == high["status"] == STATUS_APPROVED


def test_margin_note_is_internal_and_mentions_taka():
    r = ev(tx_1_month=1960)
    assert any("short of 2,000" in n for n in r["notes"])
    assert "tx_month" not in keys(r)


def test_calendar_month_coverage_and_current_month_exception():
    full = ev(stmt_calendar_months_covered=1, tx_1_month=1940, stmt_current_month_partial=False)
    assert "stmt_not_3_months" not in keys(full, "return")
    assert "tx_month" not in keys(full, "return")

    partial_enough = ev(stmt_calendar_months_covered=0, stmt_current_month_partial=True,
                        stmt_current_month_tx=1940, tx_1_month=1940)
    assert "stmt_not_3_months" not in keys(partial_enough, "return")
    assert "tx_month" not in keys(partial_enough, "return")

    partial_low = ev(stmt_calendar_months_covered=0, stmt_current_month_partial=True,
                     stmt_current_month_tx=1939, tx_1_month=1939)
    assert "tx_month" in keys(partial_low, "return")

    incomplete_previous = ev(stmt_calendar_months_covered=0, stmt_current_month_partial=False, tx_1_month=2500)
    assert "stmt_not_3_months" in keys(incomplete_previous, "return")


def test_high_mrp_still_requires_three_month_coverage_and_missing_is_safe():
    r = evaluate_application({"customer_age": 30, "profession": "job_holder", "mrp": 60000,
                              "tx_3_month": 16000, "tx_1_month": 5000, "down_payment_pct": 0})
    assert any(k == "stmt_months_covered" for k, _ in r["missing"])
    covered = evaluate_application({"customer_age": 30, "profession": "job_holder", "mrp": 60000,
                                    "tx_3_month": 16000, "tx_1_month": 5000, "stmt_months_covered": 3,
                                    "down_payment_pct": 0})
    assert "stmt_not_3_months" not in keys(covered, "return")


# ---------------------------------------------------------------- ages
@pytest.mark.parametrize("age,expect", [(30, None), (18.1, None), (17.6, "customer_age"), (17, "customer_age"), (64.9, None)])
def test_customer_age(age, expect):
    r = ev(customer_age=age)
    assert (expect in keys(r, "reject")) if expect else ("customer_age" not in keys(r))


def test_customer_age_under_18_never_passes_by_margin():
    # NID is issued from 18: the small age margin must not let a 17.5-year-old through
    assert "customer_age" in keys(ev(customer_age=17.5), "reject")


def test_customer_age_reject_has_params_and_english_template():
    r = ev(customer_age=15)
    x = [a for a in r["reasons"] if a["key"] == "customer_age"][0]
    assert x["kind"] == "reject" and x["tid"] == "rej.31" and x["params"]["range"] == "18-65"
    assert r["status"] == STATUS_REJECTED


def test_customer_above_65_5_is_rejected():
    r = ev(customer_age=70)
    assert "customer_age" in keys(r, "reject") and r["status"] == STATUS_REJECTED


def test_customer_65_to_65_5_asks_team_leader_not_reject():
    # 6-month margin: not rejected, but never silent - the TL must OK it (internal only, BP is not told)
    r = ev(customer_age=65.3)
    x = [a for a in r["reasons"] if a["key"] == "customer_age_high"][0]
    assert x["kind"] == "action" and x["tid"] is None and "team leader" in x["why"]
    assert r["status"] != STATUS_REJECTED


def test_statement_waived_ignores_name_mismatch_but_keeps_edited_flag():
    r = ev(mrp=30000, down_payment_pct=40, name_mismatch=True, guarantor_relation="friend")
    assert "g_not_family" not in keys(r)
    r = ev(mrp=30000, down_payment_pct=40, name_mismatch=True, guarantor_relation="friend", is_statement_edited=True)
    assert "flag:is_statement_edited" in keys(r, "reject")
    r = ev(mrp=30000, down_payment_pct=20, tx_1_month=3000, name_mismatch=True, guarantor_relation="friend")
    assert "g_not_family" in keys(r, "return")


def test_own_statement_ignores_guarantor_nid_checks():
    r = ev(name_mismatch=False, tx_1_month=3000, guarantor_nid_edited=True, guarantor_nid_name_mismatch=True)
    assert "flag:guarantor_nid_edited" not in keys(r) and "nid_name_g" not in keys(r)
    r = ev(name_mismatch=True, guarantor_relation="mother", tx_1_month=3000, guarantor_nid_edited=True)
    assert "flag:guarantor_nid_edited" in keys(r, "reject")


@pytest.mark.parametrize("age,tid", [(67, "gua.02"), (17, "gua.04")])
def test_guarantor_age_return(age, tid):
    r = ev(guarantor_age=age)
    x = [a for a in r["reasons"] if a["key"] == "guarantor_age"][0]
    assert x["kind"] == "return" and x["tid"] == tid
    assert r["status"] == STATUS_RETURNED


def test_guarantor_age_margin_accepted():
    assert "guarantor_age" not in keys(ev(guarantor_age=65.4))
    assert "guarantor_age" in keys(ev(guarantor_age=65.6), "return")
    assert "guarantor_age" not in keys(ev(guarantor_age=18.0))
    assert "guarantor_age" in keys(ev(guarantor_age=17.5), "return")


def test_father_statement_over_65_requires_alternate_first_blood_guarantor():
    base = {"customer_age": 30, "profession": "job_holder", "mrp": 40000, "tx_1_month": 2500,
            "stmt_calendar_months_covered": 1, "name_mismatch": True, "stmt_holder_relation": "father",
            "stmt_holder_age": 66}
    ok = evaluate_application({**base, "guarantor_relation": "mother", "guarantor_age": 45})
    assert "father_statement_overage" not in keys(ok, "return")
    bad = evaluate_application({**base, "guarantor_relation": "father", "guarantor_age": 66})
    assert "father_statement_overage" in keys(bad, "return")


# ---------------------------------------------------------------- SOP 10 Dec: down payment = no statement
def test_statement_waived_mrp_below_50k_dp40():
    r = ev(mrp=30000, down_payment_pct=40, profession="job_holder")
    assert "tx_1_month" not in [m[0] for m in r.get("missing", [])] and r["status"] == STATUS_APPROVED


def test_statement_needed_mrp_below_50k_dp20():
    r = ev(mrp=30000, down_payment_pct=20, profession="job_holder", tx_1_month=1000)
    assert "tx_month" in keys(r, "return")
    r = ev(mrp=30000, down_payment_pct=40, profession="job_holder", tx_1_month=1000)
    assert "tx_month" not in keys(r)


def test_statement_waived_high_mrp_needs_dp50():
    r40 = ev(mrp=60000, down_payment_pct=40, profession="job_holder", tx_3_month=100)
    assert "tx3_15k" in keys(r40)
    r50 = ev(mrp=60000, down_payment_pct=50, profession="job_holder")
    assert "tx3_15k" not in keys(r50) and r50["status"] == STATUS_APPROVED


# ---------------------------------------------------------------- engine returns ids, never text
def test_reasons_have_no_message_text_only_template_ids():
    r = ev(is_nid_edited=True, guarantor_age=70, has_original_nid=False, office_phone_number=True)
    for x in r["reasons"]:
        assert set(x) == {"key", "kind", "tid", "params", "why"}
        assert "msg" not in x and "text" not in x


def test_every_engine_template_id_exists_with_the_right_kind():
    for k, tid in TID.items():
        assert tid in BUILTIN, k
    for flag, tid in FLAG_TID.items():
        assert BUILTIN[tid]["kind"] == "reject", flag
    for k in ("tx_month", "tx3_15k", "slip_hours", "slip_bad", "nid_name_c", "nid_name_g", "office_phone", "g_no_prof",
              "nid_orig", "g_not_family", "spouse_proof", "g_age_high", "g_age_low", "job_id", "lic_none", "lic_expired",
              "rider", "landowner", "stmt_not_3_months"):
        assert BUILTIN[TID[k]]["kind"] == "return", k
    for k in ("rel_reject", "not_served", "outside_area", "age_customer"):
        assert BUILTIN[TID[k]]["kind"] == "reject", k


@pytest.mark.parametrize("flag", REJECT_FLAGS)
def test_each_red_flag_rejects(flag):
    r = ev(**{flag: True})
    assert ("flag:" + flag) in keys(r, "reject")
    assert r["status"] == STATUS_REJECTED


def test_not_served_and_outside_area():
    r = ev(profession="lawyer", outside_address_area=True)
    assert {"not_served:customer", "outside_area"} <= set(keys(r, "reject"))
    x = [a for a in r["reasons"] if a["key"] == "not_served:customer"][0]
    assert x["params"] == {"who": "Customer", "category": "Lawyer"}


# ---------------------------------------------------------------- rules kept from the old engine
def test_clean_case_is_approved():
    r = ev()
    assert r["status"] == STATUS_APPROVED and r["reasons"] == []


def test_original_nid_and_nid_names_and_office_phone():
    r = ev(has_original_nid=False, nid_name_mismatch=True, guarantor_nid_name_mismatch=True, office_phone_number=True)
    assert {"nid_orig", "nid_name_c", "nid_name_g", "office_phone"} <= set(keys(r, "return"))


def test_unemployed_needs_guarantor_with_profession():
    r = ev(profession="unemployed", guarantor_profession="unemployed")
    assert "g_no_prof" in keys(r, "return")
    assert evaluate_application({**BASE, "profession": "unemployed", "guarantor_profession": "job_holder"})["status"] == STATUS_APPROVED


def test_name_mismatch_rules():
    assert ev(name_mismatch=True, guarantor_relation="mother")["status"] == STATUS_APPROVED
    assert "g_not_family" in keys(ev(name_mismatch=True, guarantor_relation="friend"), "return")
    assert "spouse_proof" in keys(ev(name_mismatch=True, guarantor_relation="spouse", spouse_proof="none"), "return")
    assert ev(name_mismatch=True, guarantor_relation="spouse", spouse_proof="marriage_certificate")["status"] == STATUS_APPROVED
    assert any(m[0] == "guarantor_relation" for m in find_missing({**BASE, "name_mismatch": True}))


def test_salary_slip_outside_hours_and_handwritten():
    r = ev(salary_slip_submitted=True, submission_note="evening", salary_slip_handwritten=True)
    assert {"slip_hours", "slip_bad"} <= set(keys(r, "return"))
    r = ev(salary_slip_submitted=True, submission_datetime="2026-11-13T11:00")   # a Friday
    assert "slip_hours" in keys(r)
    r = ev(salary_slip_submitted=True, submission_datetime="2026-11-15T11:00")   # a Sunday, 11 AM
    assert "slip_hours" not in keys(r)


def test_relationship_check():
    assert "relation_major" in keys(ev(relation_check="major"), "reject")
    r = ev(relation_check="pending")
    assert "relation_pending" in keys(r, "action") and r["status"] == "ACTION REQUIRED"
    assert ev(relation_check="corrected")["status"] == STATUS_APPROVED
    assert "side_prompting" in keys(ev(side_prompting=True), "action")


@pytest.mark.parametrize("prof,extra,key", [
    ("job_holder", {"tx_3_month": 10000, "stmt_months_covered": 3, "job_id_status": "original"}, "tx3_15k"),
    ("job_holder", {"tx_3_month": 20000, "stmt_months_covered": 3, "job_id_status": "none", "down_payment_pct": 10}, "job_id"),
    ("businessman", {"tx_3_month": 20000, "stmt_months_covered": 3, "trade_license_status": "none", "down_payment_pct": 10}, "lic_none"),
    ("businessman", {"tx_3_month": 20000, "stmt_months_covered": 3, "trade_license_status": "expired", "has_shop_photos": False}, "lic_expired"),
    ("rider", {"stmt_months_covered": 3, "down_payment_pct": 20}, "rider"),
    ("house_owner", {"stmt_months_covered": 3, "down_payment_pct": 10, "rental_income": 5000}, "landowner"),
])
def test_high_mrp_actions_carry_templates(prof, extra, key):
    r = evaluate_application({"customer_age": 30, "mrp": 60000, "tx_1_month": 5000, "profession": prof, **extra})
    x = [a for a in r["reasons"] if a["key"] == key]
    assert x and x[0]["kind"] == "action" and x[0]["tid"] == TID[key]
    assert r["status"] == "ACTION REQUIRED"


def test_high_mrp_exemptions():
    r = evaluate_application({"customer_age": 30, "mrp": 60000, "tx_1_month": 5000, "profession": "job_holder", "tx_3_month": 30000, "stmt_months_covered": 3})
    assert r["status"] == STATUS_APPROVED


def test_internal_notes_exist_but_are_not_reasons():
    r = ev(repeat_customer=True, down_payment_pct=40)
    assert any("Repeat customer" in n for n in r["notes"]) and any("40%+" in n for n in r["notes"])
    assert all(x["tid"] is None or x["tid"] in BUILTIN for x in r["reasons"])


def test_missing_questions():
    r = evaluate_application({})
    assert {k for k, _ in r["missing"]} >= {"customer_age", "profession", "mrp", "tx_1_month"}
    assert r["status"] == STATUS_NEED_INFO


# ---------------------------------------------------------------- MRP < 50k vs MRP >= 50k statement rules
def test_low_mrp_passes_with_any_one_month_2000_even_if_other_months_zero():
    r = ev(mrp=45000, tx_1_month=2000, tx_3_month=2000, stmt_months_covered=3)
    assert "tx_month" not in keys(r)
    assert r["status"] == STATUS_APPROVED


def test_high_mrp_uses_15k_3month_rule_not_2k_1month_rule():
    # MRP >= 50,000: 15,000+ over 3 months passes for job_holder/student/businessman without needing 2,000 in 1 month
    r = evaluate_application({"customer_age": 30, "profession": "job_holder", "mrp": 60000, "tx_3_month": 15000, "stmt_months_covered": 3, "job_id_status": "original"})
    assert "tx_month" not in keys(r)
    assert "tx3_15k" not in keys(r)
    assert r["status"] == STATUS_APPROVED

    # With 60 BDT tolerance: 14,940 passes, 14,939 fails
    r_tol = evaluate_application({"customer_age": 30, "profession": "businessman", "mrp": 55000, "tx_3_month": 14940, "stmt_months_covered": 3, "trade_license_status": "valid"})
    assert r_tol["status"] == STATUS_APPROVED

    r_low = evaluate_application({"customer_age": 30, "profession": "job_holder", "mrp": 60000, "tx_3_month": 12000, "stmt_months_covered": 3, "job_id_status": "original"})
    assert "tx3_15k" in keys(r_low)


# ---- SOP 10 Dec: big IGNORE / REQUIRED banner data ----------------------------------------------------------------
def _ign(**kw):
    base = dict(mrp=30000, down_payment_pct=15, profession="job_holder", guarantor_relation="father", name_mismatch=None)
    base.update(kw)
    r = evaluate_application(base)
    return {x["key"]: x for x in r["ignores"]}, {x["key"]: x for x in r["musts"]}


def test_banner_statement_ignored_with_big_down_payment():
    ign, _ = _ign(down_payment_pct=40)                       # MRP below 50,000: 40%+ -> no statement
    assert "statement" in ign and ign["statement"]["params"]["need"] == 40
    ign, _ = _ign(down_payment_pct=15)
    assert "statement" not in ign
    ign, _ = _ign(mrp=60000, down_payment_pct=40, profession="rider")   # MRP 50,000+: only 50/60%
    assert "statement" not in ign
    ign, _ = _ign(mrp=60000, down_payment_pct=50, profession="rider")
    assert "statement" in ign and ign["statement"]["params"]["high"] is True


def test_banner_guarantor_nid_ignored_when_statement_is_customers_own():
    ign, must = _ign(name_mismatch=False, tx_1_month=5000, tx_3_month=9000, stmt_months_covered=3)
    assert "guarantor_nid" in ign and "first_blood" in ign and not must      # customer's own statement: guarantor can be ANYONE
    ign, must = _ign(name_mismatch=True, tx_1_month=5000, tx_3_month=9000, stmt_months_covered=3)
    assert "guarantor_nid" not in ign and "holder_nid" in must           # someone else's statement -> that person's NID + number
    ign, must = _ign(name_mismatch=True, down_payment_pct=50)             # no statement needed at all -> nothing required
    assert "holder_nid" not in must and "statement" in ign


# ---- SOP 10 Dec: ages 18-65, 6-month margin above 65 is never silent (ask the TL) ----------------------------------
@pytest.mark.parametrize("who,age,kind,key", [
    ("customer", 17.9, "reject", "customer_age"), ("customer", 65.0, None, None), ("customer", 65.3, "action", "customer_age_high"),
    ("customer", 65.7, "reject", "customer_age"),
    ("guarantor", 17.9, "return", "guarantor_age"), ("guarantor", 65.0, None, None), ("guarantor", 65.3, "action", "guarantor_age_high"),
    ("guarantor", 65.7, "return", "guarantor_age"),
])
def test_age_rules_sop_10_dec(who, age, kind, key):
    r = evaluate_application(dict(mrp=30000, down_payment_pct=15, profession="job_holder", guarantor_relation="father", **{f"{who}_age": age}))
    hits = [(x["kind"], x["key"]) for x in r["reasons"] if "age" in x["key"]]
    assert hits == ([(kind, key)] if kind else [])


def test_template_cleanup_keeps_the_most_used_ones():
    for tid in ("stm.07", "stm.26", "stm.27", "stm.04", "nid.02", "adr.06", "gua.04"):
        assert tid in BUILTIN, tid                      # used in the real return history
    for tid in ("stm.08", "stm.12", "stm.24", "biz.05", "rej.08", "rej.10", "adr.20", "gua.03", "nid.17", "nid.18"):
        assert tid not in BUILTIN, tid                  # duplicates / contradict the 10 Dec SOP


def test_banner_no_guarantor_nid_when_no_statement_is_needed():
    # 20,000 phone, 50% down payment: no statement AND no guarantor NID - customer NID, face and a call only
    ign, must = _ign(mrp=20000, down_payment_pct=50, name_mismatch=None)
    assert set(ign) == {"statement", "guarantor_nid"} and not must
    r = evaluate_application(dict(mrp=20000, down_payment_pct=50, profession="job_holder", guarantor_relation="friend",
                                  guarantor_nid_edited=True, guarantor_nid_name_mismatch=True))
    assert not [x for x in r["reasons"] if "guarantor_nid" in x["key"] or x["key"] == "nid_name_g"]   # guarantor NID is not looked at


def test_nid_scan_and_address_cleanup_sop_10_dec():
    # customer NID: original OR colour scan/print is fine, only a B/W photocopy is not (SOP: "Color scan + printed + original NID")
    assert "কালার স্ক্যান" in BUILTIN["nid.02"]["text"] and "সাদা-কালো ফটোকপি" in BUILTIN["nid.02"]["text"]
    assert "কালার স্ক্যান" in BUILTIN["nid.14"]["text"] and "nid.13" not in BUILTIN
    # address: area-level is enough -> the road / holding / landmark templates are gone
    for tid in ("adr.01", "adr.02", "adr.03", "adr.04", "adr.19"):
        assert tid not in BUILTIN, tid
    # over-age parent statement: on-site NID photo AND another first-blood relative as guarantor (SOP name-mismatch rules)
    assert "ফার্স্ট ব্লাড রিলেটিভ" in BUILTIN["stm.11"]["text"] and "ফার্স্ট ব্লাড রিলেটিভ" in BUILTIN["stm.13"]["text"]
    assert "জামিনদার দিতে হবে না" not in BUILTIN["stm.11"]["text"]


def test_first_blood_rule_ignored_only_for_the_customers_own_statement():
    ign, _ = _ign(name_mismatch=False, guarantor_relation="friend", tx_1_month=5000, tx_3_month=9000, stmt_months_covered=3)
    assert "first_blood" in ign
    r = evaluate_application(dict(mrp=30000, down_payment_pct=15, profession="job_holder", guarantor_relation="friend", name_mismatch=False,
                                  tx_1_month=5000, tx_3_month=9000, stmt_months_covered=3))
    assert not [x for x in r["reasons"] if x["key"] == "g_not_family"]         # a friend/colleague guarantor is fine here
    ign, must = _ign(name_mismatch=True, guarantor_relation="friend", tx_1_month=5000, tx_3_month=9000, stmt_months_covered=3)
    assert "first_blood" not in ign and "holder_nid" in must                    # someone else's statement: first-blood / spouse only


def test_rocket_statement_alternative_template_exists():
    t = BUILTIN["stm.32"]["text"]
    assert t.startswith("For customers who are unable to obtain their Rocket statements") and "video recording" in t
    assert BUILTIN["stm.32"]["kind"] == "return"


def test_plan_tells_the_down_payment_tier_for_the_simple_card():
    r = evaluate_application(dict(mrp=20000, down_payment_pct=15, profession="job_holder", guarantor_relation="father"))
    assert r["plan"] == {"dp": 15, "mrp": 20000, "waived": False}
    r = evaluate_application(dict(mrp=20000, down_payment_pct=40, profession="job_holder", guarantor_relation="father"))
    assert r["plan"]["waived"] is True and r["plan"]["dp"] == 40
    assert evaluate_application(dict(mrp=20000))["plan"]["dp"] is None


def test_standard_statement_period_is_required_when_not_waived():
    r = evaluate_application({"customer_age": 30, "profession": "job_holder", "mrp": 30000, "tx_1_month": 2500})
    assert any(k == "stmt_calendar_months_covered" for k, _ in r.get("missing", []))


def test_father_age_exception_uses_statement_holder_age_not_only_guarantor_age():
    data = {"customer_age": 30, "profession": "job_holder", "mrp": 30000, "tx_1_month": 2500,
            "stmt_calendar_months_covered": 1, "name_mismatch": True, "stmt_holder_relation": "father",
            "stmt_holder_age": 60, "guarantor_relation": "father", "guarantor_age": 66}
    r = evaluate_application(data)
    assert "guarantor_age" in keys(r, "return")


def test_bkash_manual_name_selection_failure_requires_reviewer_action_not_reject():
    r = evaluate_application({"customer_age": 30, "profession": "businessman", "mrp": 30000,
                              "tx_1_month": 2500, "stmt_calendar_months_covered": 1,
                              "stmt_manual_name_selection": "fewer_than_four"})
    assert r["status"] == "ACTION REQUIRED"
    assert any(x["key"] == "stmt_forensic_manual_review" and x["kind"] == "action" for x in r["reasons"])
    assert not any(x["kind"] == "reject" for x in r["reasons"])

def test_bkash_combined_forensic_signals_require_reviewer_action_not_reject():
    r = evaluate_application({"customer_age": 30, "profession": "businessman", "mrp": 30000,
                              "tx_1_month": 2500, "stmt_calendar_months_covered": 1,
                              "stmt_forensic_review": True})
    assert r["status"] == "ACTION REQUIRED"
    assert any(x["key"] == "stmt_forensic_manual_review" for x in r["reasons"])
    assert not any(x["kind"] == "reject" for x in r["reasons"])
