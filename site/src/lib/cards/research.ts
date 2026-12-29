import schemaJson from './research-schema.json' with { type: 'json' };
import type { CardDoc } from './types.ts';
import { checkScenarios, computeScenarios } from './valuation.ts';

export const CATEGORY_21 = ["core_credit_entry", "core_credit_mid", "core_credit_premium", "core_credit_super_premium", "ltf_credit", "cashback_credit", "upi_rupay_credit", "travel_airlines_credit", "hotel_loyalty_credit", "fuel_credit", "dining_movies_lifestyle_credit", "cobrand_shopping_credit", "fd_backed_credit", "business_corporate_credit", "charge_card", "rupay_select_debit", "premium_salary_wealth_debit", "govt_kisan_ncmc_debit", "forex_multi_currency", "prepaid_gift_meal", "discontinued_legacy_reference"] as const;
export type Category21 = (typeof CATEGORY_21)[number];
export const CATEGORY_21_LABELS: Readonly<Record<Category21, string>> = {
  "core_credit_entry": "Entry credit",
  "core_credit_mid": "Mid-tier credit",
  "core_credit_premium": "Premium credit",
  "core_credit_super_premium": "Super-premium credit",
  "ltf_credit": "Lifetime-free credit",
  "cashback_credit": "Cashback credit",
  "upi_rupay_credit": "UPI / RuPay credit",
  "travel_airlines_credit": "Travel & airline credit",
  "hotel_loyalty_credit": "Hotel loyalty credit",
  "fuel_credit": "Fuel credit",
  "dining_movies_lifestyle_credit": "Dining, movies & lifestyle credit",
  "cobrand_shopping_credit": "Shopping co-brand credit",
  "fd_backed_credit": "FD-backed credit",
  "business_corporate_credit": "Business & corporate credit",
  "charge_card": "Charge cards",
  "rupay_select_debit": "RuPay Select debit",
  "premium_salary_wealth_debit": "Premium, salary & wealth debit",
  "govt_kisan_ncmc_debit": "Government, Kisan & NCMC debit",
  "forex_multi_currency": "Forex & multi-currency",
  "prepaid_gift_meal": "Prepaid, gift & meal",
  "discontinued_legacy_reference": "Discontinued & legacy reference"
};

export type RulePeriod = {
  kind: 'transaction' | 'calendar_month' | 'statement_cycle' | 'calendar_quarter' | 'calendar_year' | 'membership_year' | 'days_from_event';
  count: number | null;
  anchor: string | null;
  relative_offset: number | null;
};
export type SpendBasis = { date_basis: 'transaction_date' | 'settlement_date' | null; amount_basis: 'gross' | 'net_of_reversals' | null };
export type IssuerConditions = {
  merchant_names: string[]; included_mccs: string[]; excluded_mccs: string[]; channels: string[];
  requires_issuer_mid_tid_match: boolean | null; min_transaction_inr: number | null;
  spend_basis: SpendBasis | null; exclusions: string[]; raw_terms: string | null;
};
export type ResearchDocument = {
  document_id: string; url: string; title: string;
  kind: 'product' | 'mitc' | 'reward_terms' | 'benefit_terms' | 'change_notice' | 'other';
  published_on: string | null; effective_from: string | null; effective_to: string | null; checked_at: string;
};
export type QuotedEvidence = {
  evidence_id?: string; document_id?: string | null; quotation?: string | null; locator?: string | null;
  effective_from?: string | null; effective_to?: string | null; status?: 'supported' | 'conflicting' | 'superseded';
  reported_value_json?: string | null;
};
export type ResearchGap = {
  paths: string[]; topic: string; status: 'not_reviewed' | 'unavailable' | 'not_disclosed' | 'conflicting' | 'calculation_unsupported';
  reason: string; document_ids: string[]; evidence_ids?: string[]; claim_ids?: string[];
};
/** Provenance only: reported_value_json preserves a submitted value, never an executable or assigned fact. */
export type ResearchClaim = {
  claim_id: string; paths: string[]; topic: string; reported_value_json: string | null; source_url: string; checked_at: string;
  quotation: string | null; locator: string | null; document_id: string | null;
  effective_from: string | null; effective_to: string | null;
  status: 'supported' | 'conflicting' | 'superseded' | 'unmapped'; reason: string | null;
};
export type EarningRule = {
  rule_id: string; rate_kind: 'total' | 'base' | 'incremental' | null;
  earn_points: number | null; earn_spend_unit_inr: number | null; reward_pct: number | null;
  conditions: IssuerConditions; cap_group_ids: string[]; evidence_ids: string[];
};
export type CapGroup = {
  cap_group_id: string; amount: number | null; unit: 'INR' | 'points' | 'visits' | 'vouchers' | null;
  period: RulePeriod | null; applies_to_rule_ids: string[]; component: 'total' | 'base' | 'incremental' | null;
  parent_cap_group_id: string | null; evidence_ids: string[];
};
export type FeeRule = {
  fee_rule_id: string; fee_kind: string | null; conditions: IssuerConditions;
  threshold_inr: number | null; threshold_operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | null;
  charge_basis: 'full_transaction' | 'amount_above_threshold' | 'aggregate_period' | 'fixed' | null;
  fee_pct: number | null; flat_fee_inr: number | null; min_fee_inr: number | null; max_fee_inr: number | null;
  cap_period: RulePeriod | null; tax_treatment: 'included' | 'extra' | 'exempt' | 'unknown'; tax_rate_pct: number | null;
  effective_from: string | null; effective_to: string | null; evidence_ids: string[];
};
export type ExclusionRule = {
  exclusion_id: string; scope: 'reward' | 'milestone' | 'fee_waiver' | 'lounge'; applies_to_rule_ids: string[];
  mccs: string[]; merchant_names: string[]; channels: string[]; transaction_types: string[];
  effective_from: string | null; effective_to: string | null; evidence_ids: string[]; raw_terms: string | null;
};
export type FulfillmentWindow = { value: number | null; unit: 'days' | 'months' | 'years' | null; anchor: string | null };
export type BenefitIssuerTerms = {
  entitlement_quantity: number | null; entitlement_period: RulePeriod | null;
  qualifying_spend_inr: number | null; qualifying_period: RulePeriod | null; spend_basis: SpendBasis | null;
  excluded_transaction_types: string[]; choice_group_id: string | null; choice_limit: number | null;
  prerequisites: string[];
  fulfillment: { claim_channel: string | null; delay: FulfillmentWindow | null; claim_window: FulfillmentWindow | null; usage_validity: FulfillmentWindow | null; restrictions: string[] } | null;
  transfer_allowed: boolean | null; gifting_allowed: boolean | null; resale_allowed: boolean | null; evidence_ids: string[];
};
export type RedemptionTerms = {
  evidence_ids?: string[]; effective_from?: string | null; effective_to?: string | null; channel?: string | null;
  cap_amount?: number | null; cap_unit?: 'INR' | 'points' | 'visits' | 'vouchers' | null; cap_period?: RulePeriod | null;
  redemption_share_pct?: number | null; tax_treatment?: 'included' | 'extra' | 'exempt' | 'unknown'; tax_rate_pct?: number | null;
  monthly_max_points?: number | null;
  monthly_max_redemption_inr?: number | null;
};
export type ValuationAssumption = {
  assumption_id: string; target_path: string; value: number | string | boolean | null; unit: string | null;
  rationale: string; basis: 'editorial_scenario' | 'user_hypothetical'; checked_at: string | null;
  period?: RulePeriod | null; scenario?: 'low_end' | 'base_case' | 'high_end' | null;
};
export type CalculationDetail = {
  output_path: string; status: 'computed' | 'unsupported' | 'unknown'; input_paths: string[]; assumption_ids: string[]; rule_ids: string[];
  formula_description: string | null; calculator_version: string; warnings: string[];
};

/** Null is unknown, never a negative answer. Empty arrays make no completeness claim. */
export type CardRecordV2 = {
  schema_version: "2.1.0";
  identity: {
    max_addon_cards: number | null;
    id: string;
    slug: string;
    variant_group_id: string | null;
    predecessor_card_id: string | null;
    successor_card_id: string | null;
    name: string;
    short_name: string | null;
    bank_slug: string;
    bank_name: string;
    issuer_type: string | null;
    card_type: string | null;
    category_21: "core_credit_entry" | "core_credit_mid" | "core_credit_premium" | "core_credit_super_premium" | "ltf_credit" | "cashback_credit" | "upi_rupay_credit" | "travel_airlines_credit" | "hotel_loyalty_credit" | "fuel_credit" | "dining_movies_lifestyle_credit" | "cobrand_shopping_credit" | "fd_backed_credit" | "business_corporate_credit" | "charge_card" | "rupay_select_debit" | "premium_salary_wealth_debit" | "govt_kisan_ncmc_debit" | "forex_multi_currency" | "prepaid_gift_meal" | "discontinued_legacy_reference" | null;
    network_tier: string | null;
    tier: string | null;
    co_brand_partner: string | null;
    material: string | null;
    status: string | null;
    effective_from: string | null;
    launch_date: string | null;
    issuer_last_updated_date: string | null;
    is_ltf: boolean | null;
    is_contactless: boolean | null;
    is_virtual_issued: boolean | null;
    is_upi_enabled: boolean | null;
    is_ncmc_enabled: boolean | null;
    is_addon_available: boolean | null;
    linked_account_required: boolean | null;
    upgrade_candidates: string[];
    sub_types: string[];
    network: string[];
    linked_account_names: string[];
    tags: string[];
    best_for: string[];
  };
  fees_and_charges: {
    fee_rules?: FeeRule[];
    joining_fee_inr: number | null;
    joining_fee_waiver_spend_inr: number | null;
    joining_fee_waiver_days: number | null;
    annual_fee_inr: number | null;
    annual_fee_waiver_spend_inr: number | null;
    renewal_benefit_value_inr: number | null;
    addon_joining_fee_inr: number | null;
    addon_annual_fee_inr: number | null;
    card_replacement_fee_inr: number | null;
    reissue_damaged_fee_inr: number | null;
    hotlisting_fee_inr: number | null;
    forex_markup_pct: number | null;
    dcc_markup_pct: number | null;
    interest_rate_monthly_pct: number | null;
    interest_rate_apr_pct: number | null;
    default_interest_rate_monthly_pct: number | null;
    interest_free_period_min_days: number | null;
    interest_free_period_max_days: number | null;
    missed_mad_extra_penalty_inr: number | null;
    cash_advance_fee_pct: number | null;
    cash_advance_min_fee_inr: number | null;
    cash_advance_interest_monthly_pct: number | null;
    cash_payment_fee_inr: number | null;
    overlimit_fee_pct: number | null;
    overlimit_min_fee_inr: number | null;
    cheque_bounce_or_autodebit_fee_pct: number | null;
    cheque_bounce_min_fee_inr: number | null;
    duplicate_statement_fee_inr: number | null;
    charge_slip_retrieval_fee_inr: number | null;
    redemption_fee_inr: number | null;
    rent_fee_pct: number | null;
    rent_fee_threshold_inr: number | null;
    education_fee_pct: number | null;
    utility_surcharge_pct: number | null;
    utility_surcharge_threshold_inr: number | null;
    wallet_load_fee_pct: number | null;
    wallet_load_threshold_inr: number | null;
    gaming_fee_pct: number | null;
    gaming_threshold_inr: number | null;
    fuel_surcharge_fee_pct: number | null;
    fuel_surcharge_threshold_inr: number | null;
    fuel_surcharge_waiver_pct: number | null;
    fuel_surcharge_min_txn_inr: number | null;
    fuel_surcharge_max_txn_inr: number | null;
    fuel_surcharge_monthly_cap_inr: number | null;
    emi_processing_fee_pct: number | null;
    emi_min_fee_inr: number | null;
    emi_foreclosure_fee_pct: number | null;
    balance_transfer_fee_pct: number | null;
    gst_rate_pct: number | null;
    annual_fee_waiver_period: string | null;
    renewal_benefit_description: string | null;
    minimum_amount_due_rule: string | null;
    railway_ticket_surcharge_rule: string | null;
    joining_fee_gst_extra: boolean | null;
    annual_fee_gst_extra: boolean | null;
    forex_gst_extra: boolean | null;
    education_fee_third_party_only: boolean | null;
    fuel_waiver_networks: string[];
    late_payment_fee_slabs: {
      min_inclusive?: boolean | null;
      max_inclusive?: boolean | null;
      min_outstanding_inr: number | null;
      max_outstanding_inr: number | null;
      fee_inr: number | null;
      notes: string | null;
    }[];
  };
  limits_and_non_credit_fields: {
    min_fd_amount_inr: number | null;
    max_fd_amount_inr: number | null;
    fd_credit_limit_pct: number | null;
    min_balance_requirement_inr: number | null;
    daily_atm_limit_inr: number | null;
    daily_pos_limit_inr: number | null;
    daily_ecom_limit_inr: number | null;
    daily_contactless_limit_inr: number | null;
    card_load_cap_inr: number | null;
    reload_fee_pct: number | null;
    atm_withdrawal_fee_domestic_inr: number | null;
    atm_withdrawal_fee_intl_inr: number | null;
    inactivity_fee_inr: number | null;
    international_usage_allowed: boolean | null;
    supported_currencies: string[];
  };
  category_rates: {
    online: {
      reward_pct: number | null;
      monthly_cap_inr: number | null;
      quarterly_cap_inr?: number | null;
      annual_cap_inr?: number | null;
      min_spend_inr?: number | null;
      reward_cap_amount?: number | null;
      reward_cap_unit?: 'INR' | 'points' | null;
      cap_period?: RulePeriod | null;
      notes: string | null;
    };
    offline: {
      reward_pct: number | null;
      monthly_cap_inr: number | null;
      quarterly_cap_inr?: number | null;
      annual_cap_inr?: number | null;
      min_spend_inr?: number | null;
      reward_cap_amount?: number | null;
      reward_cap_unit?: 'INR' | 'points' | null;
      cap_period?: RulePeriod | null;
      notes: string | null;
    };
    dining: {
      reward_pct: number | null;
      monthly_cap_inr: number | null;
      quarterly_cap_inr?: number | null;
      annual_cap_inr?: number | null;
      min_spend_inr?: number | null;
      reward_cap_amount?: number | null;
      reward_cap_unit?: 'INR' | 'points' | null;
      cap_period?: RulePeriod | null;
      notes: string | null;
    };
    travel: {
      reward_pct: number | null;
      monthly_cap_inr: number | null;
      quarterly_cap_inr?: number | null;
      annual_cap_inr?: number | null;
      min_spend_inr?: number | null;
      reward_cap_amount?: number | null;
      reward_cap_unit?: 'INR' | 'points' | null;
      cap_period?: RulePeriod | null;
      notes: string | null;
    };
    utilities: {
      reward_pct: number | null;
      monthly_cap_inr: number | null;
      quarterly_cap_inr?: number | null;
      annual_cap_inr?: number | null;
      min_spend_inr?: number | null;
      reward_cap_amount?: number | null;
      reward_cap_unit?: 'INR' | 'points' | null;
      cap_period?: RulePeriod | null;
      notes: string | null;
    };
    fuel: {
      reward_pct: number | null;
      monthly_cap_inr: number | null;
      quarterly_cap_inr?: number | null;
      annual_cap_inr?: number | null;
      min_spend_inr?: number | null;
      reward_cap_amount?: number | null;
      reward_cap_unit?: 'INR' | 'points' | null;
      cap_period?: RulePeriod | null;
      notes: string | null;
    };
    upi: {
      reward_pct: number | null;
      monthly_cap_inr: number | null;
      quarterly_cap_inr?: number | null;
      annual_cap_inr?: number | null;
      min_spend_inr?: number | null;
      reward_cap_amount?: number | null;
      reward_cap_unit?: 'INR' | 'points' | null;
      cap_period?: RulePeriod | null;
      notes: string | null;
    };
    forex: {
      reward_pct: number | null;
      monthly_cap_inr: number | null;
      quarterly_cap_inr?: number | null;
      annual_cap_inr?: number | null;
      min_spend_inr?: number | null;
      reward_cap_amount?: number | null;
      reward_cap_unit?: 'INR' | 'points' | null;
      cap_period?: RulePeriod | null;
      notes: string | null;
    };
    rent: {
      reward_pct: number | null;
      monthly_cap_inr: number | null;
      quarterly_cap_inr?: number | null;
      annual_cap_inr?: number | null;
      min_spend_inr?: number | null;
      reward_cap_amount?: number | null;
      reward_cap_unit?: 'INR' | 'points' | null;
      cap_period?: RulePeriod | null;
      notes: string | null;
    };
    education: {
      reward_pct: number | null;
      monthly_cap_inr: number | null;
      quarterly_cap_inr?: number | null;
      annual_cap_inr?: number | null;
      min_spend_inr?: number | null;
      reward_cap_amount?: number | null;
      reward_cap_unit?: 'INR' | 'points' | null;
      cap_period?: RulePeriod | null;
      notes: string | null;
    };
  };
  benefits_catalog: {
    issuer_terms?: BenefitIssuerTerms;
    applicability?: 'first_year' | 'renewal' | 'recurring' | null;
    quantity_per_year: number | null;
    benefit_id: string | null;
    benefit_name: string | null;
    category: string | null;
    effective_from: string | null;
    unit: string | null;
    pricing: {
      value_basis?: 'per_unit' | 'annual_total' | null;
      cost_basis?: 'per_unit' | 'annual_total' | null;
      utilization_quantity?: { low_end: number | null; base_case: number | null; high_end: number | null };
      benefit_cost_inr: number | null;
      spend_required_to_unlock_inr: number | null;
      low_end_value_inr: number | null;
      base_case_value_inr: number | null;
      high_end_value_inr: number | null;
      resale_haircut_pct: number | null;
      resale_low_end_inr: number | null;
      resale_base_case_inr: number | null;
      resale_high_end_inr: number | null;
      liquidity_rating: string | null;
      valuation_confidence: string | null;
      last_price_check_date: string | null;
      valuation_assumption: string | null;
      is_transferable_or_resellable: boolean | null;
    };
  }[];
  valuation_model: {
    assumptions?: ValuationAssumption[];
    calculation_details?: CalculationDetail[];
    gst_pct: number | null;
    gross_fee_inr: number | null;
    fee_with_gst_inr: number | null;
    resale_haircut_pct: number | null;
    resale_notes: string | null;
    scenarios: {
      low_end: {
        period?: 'first_year' | 'renewal' | null;
        resale_benefit_direct_cost_inr?: number | null;
        assumed_annual_spend_inr: number | null;
        net_fee_paid_inr: number | null;
        benefit_direct_cost_inr: number | null;
        rewards_value_inr: number | null;
        perks_and_milestones_value_inr: number | null;
        gross_benefit_value_inr: number | null;
        resale_value_inr: number | null;
        net_benefit_inr: number | null;
        net_resale_benefit_inr: number | null;
        fee_waived: boolean | null;
      };
      base_case: {
        period?: 'first_year' | 'renewal' | null;
        resale_benefit_direct_cost_inr?: number | null;
        assumed_annual_spend_inr: number | null;
        net_fee_paid_inr: number | null;
        benefit_direct_cost_inr: number | null;
        rewards_value_inr: number | null;
        perks_and_milestones_value_inr: number | null;
        gross_benefit_value_inr: number | null;
        resale_value_inr: number | null;
        net_benefit_inr: number | null;
        net_resale_benefit_inr: number | null;
        fee_waived: boolean | null;
      };
      high_end: {
        period?: 'first_year' | 'renewal' | null;
        resale_benefit_direct_cost_inr?: number | null;
        assumed_annual_spend_inr: number | null;
        net_fee_paid_inr: number | null;
        benefit_direct_cost_inr: number | null;
        rewards_value_inr: number | null;
        perks_and_milestones_value_inr: number | null;
        gross_benefit_value_inr: number | null;
        resale_value_inr: number | null;
        net_benefit_inr: number | null;
        net_resale_benefit_inr: number | null;
        fee_waived: boolean | null;
      };
    };
  };
  rewards: {
    earning_rules?: EarningRule[];
    cap_groups?: CapGroup[];
    base_earn_points: number | null;
    base_earn_spend_unit_inr: number | null;
    base_reward_pct: number | null;
    upi_reward_pct: number | null;
    best_redemption_value_inr: number | null;
    statement_credit_value_inr: number | null;
    points_expiry_months: number | null;
    reward_type: string | null;
    unit_name: string | null;
    base_earn_raw: string | null;
    upi_earn_rate_raw: string | null;
    auto_credit_to_statement: boolean | null;
    accelerated_rules: {
      merchant_or_category?: string | null;
      mccs?: string[];
      reward_cap_amount?: number | null;
      reward_cap_unit?: 'INR' | 'points' | null;
      quarterly_cap_inr?: number | null;
      annual_cap_inr?: number | null;
      cap_period?: RulePeriod | null;
      min_transaction_inr?: number | null;
      reward_pct: number | null;
      spend_min_inr: number | null;
      spend_max_inr: number | null;
      monthly_cap_inr: number | null;
      category: string | null;
      earn_rate_raw: string | null;
      period: string | null;
      conditions: string | null;
    }[];
    redemption_options: (RedemptionTerms & {
      option_id?: string;
      value_per_point_inr: number | null;
      min_points: number | null;
      fee_inr: number | null;
      method: string | null;
      notes: string | null;
    })[];
    transfer_partners: (RedemptionTerms & {
      transfer_id?: string;
      destination_unit?: string | null;
      ratio_kind?: 'exact' | 'up_to' | null;
      min_source_points?: number | null;
      increment_source_points?: number | null;
      max_source_points?: number | null;
      beneficiary_restriction?: string | null;
      processing_time_raw?: string | null;
      points_from: number | null;
      points_to: number | null;
      fee_inr: number | null;
      partner: string | null;
      ratio_raw: string | null;
      notes: string | null;
    })[];
  };
  lounge_access: {
    domestic_airport: {
      visits_count: number | null;
      spend_condition_inr: number | null;
      spend_condition_cycles: number | null;
      spend_condition_cycles_label?: string | null;
      guest_visits_count: number | null;
      validation_charge_inr: number | null;
      period: string | null;
      network_program: string | null;
      spend_condition_period: string | null;
      lounge_list_url: string | null;
      enabled: boolean | null;
      visits_unlimited: boolean | null;
      addon_eligible: boolean | null;
    };
    international_airport: {
      visits_count: number | null;
      spend_condition_inr: number | null;
      guest_visits_count: number | null;
      guest_visit_fee_usd: number | null;
      period: string | null;
      network_program: string | null;
      spend_condition_period: string | null;
      lounge_list_url: string | null;
      enabled: boolean | null;
      visits_unlimited: boolean | null;
      priority_pass_fee_waived: boolean | null;
      addon_eligible: boolean | null;
      domestic_use_allowed: boolean | null;
    };
    railway: {
      visits_count: number | null;
      spend_condition_inr: number | null;
      period: string | null;
      spend_condition_period: string | null;
      lounge_list_url: string | null;
      enabled: boolean | null;
    };
  };
  lifestyle_and_perks: {
    golf: {
      rounds_or_lessons_per_month: number | null;
      spend_condition_inr: number | null;
      spend_condition_period: string | null;
      notes: string | null;
      enabled: boolean | null;
    };
    movies: {
      max_discount_inr: number | null;
      uses_per_month: number | null;
      min_tickets: number | null;
      spend_condition_inr: number | null;
      platform: string | null;
      offer_type: string | null;
      spend_condition_period: string | null;
      enabled: boolean | null;
    };
    dining: {
      discount_pct: number | null;
      monthly_cap_inr: number | null;
      min_bill_inr: number | null;
      program: string | null;
      notes: string | null;
      enabled: boolean | null;
    };
    rupay_select_and_wellness: {
      spa_sessions: string | null;
      gym_membership: string | null;
      health_checkup: string | null;
      pharmacy_vouchers: string | null;
      ott_memberships: string | null;
      ott_membership_names?: string[];
      cab_vouchers: string | null;
      concierge_24x7: boolean | null;
      airport_meet_and_greet: boolean | null;
      roadside_assistance: boolean | null;
    };
  };
  insurance_and_protection: {
    air_accident_cover_inr: number | null;
    personal_accident_cover_inr: number | null;
    lost_card_cover_inr: number | null;
    purchase_protection_inr: number | null;
    baggage_loss_or_delay_inr: number | null;
    flight_delay_cover_inr: number | null;
    trip_cancellation_inr: number | null;
    medical_emergency_cover_inr: number | null;
    insurance_claim_conditions: string | null;
    zero_liability_cover: boolean | null;
  };
  exclusions: {
    rules?: ExclusionRule[];
    no_reward_categories: string[];
    no_reward_mccs: string[];
    no_milestone_categories: string[];
    no_fee_waiver_categories: string[];
    no_lounge_spend_categories: string[];
    excluded_merchants: string[];
  };
  operational_and_friction: {
    cooling_off_period_days: number | null;
    co_brand_lock_in_risk: string | null;
    max_cards_per_bank_rule: string | null;
    lounge_redemption_method: string | null;
    perk_booking_lead_time_notes: string | null;
    nodal_or_ombudsman_url: string | null;
    customer_care_phone: string | null;
    card_art_path: string | null;
    bank_logo_slug: string | null;
    instant_freeze_supported: boolean | null;
    virtual_card_supported: boolean | null;
    billing_date_change_supported: boolean | null;
    addon_shares_caps_and_lounge: boolean | null;
    app_channel_controls: string[];
    app_channel_controls_available?: boolean | null;
    payment_rails_supported: string[];
  };
  eligibility_and_application: {
    min_age_salaried: number | null;
    max_age_salaried: number | null;
    min_age_self_employed: number | null;
    max_age_self_employed: number | null;
    min_income_salaried_monthly_inr: number | null;
    min_income_salaried_annual_inr: number | null;
    min_income_self_employed_itr_inr: number | null;
    min_cibil_recommended: number | null;
    existing_card_rules: string | null;
    official_apply_url: string | null;
    income_disclosed: boolean | null;
    indian_citizen_only: boolean | null;
    nri_eligible: boolean | null;
    employment_types: string[];
    city_or_pincode_restrictions: string[];
    required_documents: string[];
  };
  audit_and_evidence: {
    documents?: ResearchDocument[];
    research_gaps?: ResearchGap[];
    sourced_claims?: ResearchClaim[];
    null_fields_count: number | null;
    confidence_score: number | null;
    official_product_url: string | null;
    mitc_kfs_pdf_url: string | null;
    reward_terms_url: string | null;
    lounge_terms_url: string | null;
    co_brand_url: string | null;
    last_verified: string | null;
    verified_by: string | null;
    pros: string[];
    cons: string[];
    notes: string[];
    devaluation_history: {
      date: string | null;
      description: string | null;
      source_url: string | null;
    }[];
    field_evidence?: (QuotedEvidence & {
      path: string | null;
      source_url: string | null;
      checked_at: string | null;
      source_kind: "official" | "legacy";
      note: string | null;
    })[];
    legacy_provenance?: {
      origin: string | null;
      last_verified: string | null;
      confidence: string | null;
      filled_from_legacy: boolean | null;
      sources: string[];
    };
  };
};

export type BenefitRecord = CardRecordV2['benefits_catalog'][number];
export type BenefitPricing = BenefitRecord['pricing'];
export type ScenarioRecord = CardRecordV2['valuation_model']['scenarios']['base_case'];

export interface ResearchOverlay {
  cardId: string;
  category: Category21 | null;
  checkedAt: string;
  sources: { url: string; title: string }[];
  evidence: (QuotedEvidence & { path: string; value: unknown; sourceUrl: string; checked_at?: string })[];
  notes: string[];
  documents?: ResearchDocument[];
  research_gaps?: ResearchGap[];
  sourced_claims?: ResearchClaim[];
}

type SchemaNode = {
  type?: string | readonly string[];
  const?: unknown;
  enum?: readonly unknown[];
  required?: readonly string[];
  properties?: Record<string, SchemaNode>;
  items?: SchemaNode;
  additionalProperties?: boolean;
  minLength?: number;
  minimum?: number;
  maximum?: number;
  pattern?: string;
  format?: string;
};
const schema = schemaJson as SchemaNode;
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const safeId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const dateOnly = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (value: unknown): value is string => typeof value === 'string' && dateOnly.test(value) &&
  Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

function schemaErrors(value: unknown, node: SchemaNode, path: string, errors: string[]): void {
  if (!Object.keys(node).length) return;
  const types = typeof node.type === 'string' ? [node.type] : node.type ?? [];
  const actual = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
  if (types.length > 0 && !types.includes(actual) && !(actual === 'number' && types.includes('integer') && Number.isInteger(value))) {
    errors.push(`${path}: expected ${types.join(' or ')}, received ${actual}`);
    return;
  }
  if ('const' in node && value !== node.const) errors.push(`${path}: must equal ${String(node.const)}`);
  if (node.enum && !node.enum.includes(value)) errors.push(`${path}: unsupported value`);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) errors.push(`${path}: number must be finite`);
    if (value < 0 && !/\.(net_benefit_inr|net_resale_benefit_inr|relative_offset|value)$/.test(path)) errors.push(`${path}: number must not be negative`);
    if (node.minimum !== undefined && value < node.minimum) errors.push(`${path}: number must be at least ${node.minimum}`);
    if (node.maximum !== undefined && value > node.maximum) errors.push(`${path}: number must not exceed ${node.maximum}`);
    if (/_pct$/.test(path) && value > 100) errors.push(`${path}: percentage must not exceed 100`);
  }
  if (typeof value === 'string') {
    if (node.minLength && value.trim().length < node.minLength) errors.push(`${path}: must not be empty`);
    if (node.pattern && !new RegExp(node.pattern).test(value)) errors.push(`${path}: invalid format`);
    if (/(_url|\.url)$/.test(path)) {
      try {
        const url = new URL(value);
        if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || !url.hostname) errors.push(`${path}: expected an HTTP(S) URL without credentials`);
      } catch {
        errors.push(`${path}: expected an HTTP(S) URL without credentials`);
      }
    }
    if ((node.format === 'date' || /\.(effective_from|effective_to|published_on|launch_date|issuer_last_updated_date|last_price_check_date|last_verified|checked_at|date)$/.test(path)) && !validDate(value)) errors.push(`${path}: invalid date`);
  }
  if (Array.isArray(value)) {
    if (!node.items) errors.push(`${path}: array item schema is missing`);
    else value.forEach((item, index) => schemaErrors(item, node.items!, `${path}[${index}]`, errors));
  } else if (object(value)) {
    if (typeof value.effective_from === 'string' && typeof value.effective_to === 'string' && value.effective_from > value.effective_to) errors.push(`${path}: effective_to precedes effective_from`);
    for (const key of node.required ?? []) {
      if (!Object.hasOwn(value, key)) errors.push(`${path}.${key}: required field missing`);
    }
    for (const [key, child] of Object.entries(value)) {
      const childSchema = node.properties && Object.hasOwn(node.properties, key) ? node.properties[key] : undefined;
      if (childSchema) schemaErrors(child, childSchema, `${path}.${key}`, errors);
      else if (node.additionalProperties === false) errors.push(`${path}.${key}: unsupported field`);
    }
  }
}

function unknownValue(node: SchemaNode): unknown {
  if ('const' in node) return node.const;
  if (node.type === 'object') {
    return Object.fromEntries(Object.entries(node.properties ?? {}).filter(([key, child]) =>
      node.required?.includes(key) || child.type === 'array' || (Array.isArray(child.type) && child.type.includes('null'))
    ).map(([key, child]) => [key, unknownValue(child)]));
  }
  if (node.type === 'array') return [];
  if (Array.isArray(node.type) && node.type.includes('null')) return null;
  if (node.type === 'string') return '';
  throw new Error('Research schema has a required field without an unknown representation');
}

/** New research starts unknown. No implicit INR currency, GST, eligibility or benefit prices. */
export function createEmptyRecord(identity: Pick<CardRecordV2['identity'], 'id' | 'name' | 'bank_slug' | 'bank_name'>): CardRecordV2 {
  const record = unknownValue(schema) as CardRecordV2;
  Object.assign(record.identity, identity, { slug: identity.id });
  // Omission selects the calculator's legacy renewal default; an imported explicit null
  // remains an unknown period and must never be normalized to that default.
  for (const scenario of Object.values(record.valuation_model.scenarios)) delete scenario.period;
  return record;
}

/** Checks the full JSON schema, not just the fields used by the current UI. */
export function validateCardRecord(value: unknown): string[] {
  const errors: string[] = [];
  schemaErrors(value, schema, 'card', errors);
  if (!errors.length) {
    const record = value as CardRecordV2;
    if (!safeId.test(record.identity.id)) errors.push('card.identity.id: unsafe asset ID');
    if (!safeId.test(record.identity.bank_slug)) errors.push('card.identity.bank_slug: unsafe issuer ID');
    const benefitIds = new Set<string>();
    for (const benefit of record.benefits_catalog) {
      if ((benefit.issuer_terms?.resale_allowed === false || benefit.pricing.is_transferable_or_resellable === false) &&
        [benefit.pricing.resale_low_end_inr, benefit.pricing.resale_base_case_inr, benefit.pricing.resale_high_end_inr].some((amount) => amount !== null && amount > 0)) errors.push(`card.benefits_catalog: prohibited positive resale price for ${benefit.benefit_id ?? 'unnamed benefit'}`);
      if (!benefit.benefit_id) continue;
      if (!safeId.test(benefit.benefit_id)) errors.push(`card.benefits_catalog: invalid benefit ID ${benefit.benefit_id}`);
      if (benefitIds.has(benefit.benefit_id)) errors.push(`card.benefits_catalog: duplicate benefit ID ${benefit.benefit_id}`);
      benefitIds.add(benefit.benefit_id);
    }
    validateReferences(record, errors);
  }
  return errors;
}

export function assertCardRecord(value: unknown): asserts value is CardRecordV2 {
  const errors = validateCardRecord(value);
  if (errors.length) throw new Error(`Invalid CardRecordV2:\n${errors.join('\n')}`);
}

function httpsUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !!url.hostname;
  } catch {
    return false;
  }
}

function pathSegments(path: string): { key: string; id?: string }[] | undefined {
  const parts: { key: string; id?: string }[] = [];
  for (const part of path.split('.')) {
    const match = /^([a-z][a-z0-9_]*)(?:\[([a-z0-9]+(?:-[a-z0-9]+)*)\])?$/.exec(part);
    if (!match) return undefined;
    parts.push({ key: match[1]!, ...(match[2] ? { id: match[2] } : {}) });
  }
  return parts;
}
function nodeForPath(path: string): SchemaNode | undefined {
  let current: SchemaNode | undefined = schema;
  const parts = pathSegments(path);
  if (!parts) return undefined;
  for (const part of parts) {
    current = current?.properties && Object.hasOwn(current.properties, part.key) ? current.properties[part.key] : undefined;
    if (part.id) current = current?.items;
  }
  return current;
}
const itemIdKeys = ['benefit_id', 'rule_id', 'cap_group_id', 'fee_rule_id', 'exclusion_id', 'option_id', 'transfer_id', 'document_id', 'evidence_id', 'assumption_id', 'claim_id'];
function recordPath(record: CardRecordV2, path: string): unknown {
  let current: unknown = record;
  for (const part of pathSegments(path) ?? []) {
    if (!object(current)) return undefined;
    current = current[part.key];
    if (part.id) current = Array.isArray(current) ? current.find((entry) => object(entry) && itemIdKeys.some((key) => entry[key] === part.id)) : undefined;
  }
  return current;
}
function validateReferences(record: CardRecordV2, errors: string[]): void {
  const audit = record.audit_and_evidence;
  const index = (items: readonly unknown[], key: string, label: string): Set<string> => {
    const found = new Set<string>();
    for (const item of items) if (object(item) && typeof item[key] === 'string') {
      const id = item[key] as string;
      if (found.has(id)) errors.push(`${label}: duplicate ID ${id}`);
      found.add(id);
    }
    return found;
  };
  const documents = index(audit.documents ?? [], 'document_id', 'documents');
  const evidence = index(audit.field_evidence ?? [], 'evidence_id', 'field_evidence');
  const claims = index(audit.sourced_claims ?? [], 'claim_id', 'sourced_claims');
  const assumptions = index(record.valuation_model.assumptions ?? [], 'assumption_id', 'assumptions');
  const earning = index(record.rewards.earning_rules ?? [], 'rule_id', 'earning_rules');
  const caps = index(record.rewards.cap_groups ?? [], 'cap_group_id', 'cap_groups');
  const fees = index(record.fees_and_charges.fee_rules ?? [], 'fee_rule_id', 'fee_rules');
  const exclusions = index(record.exclusions.rules ?? [], 'exclusion_id', 'exclusions.rules');
  const benefits = new Set(record.benefits_catalog.flatMap((benefit) => benefit.benefit_id ? [benefit.benefit_id] : []));
  const options = index(record.rewards.redemption_options, 'option_id', 'redemption_options');
  const transfers = index(record.rewards.transfer_partners, 'transfer_id', 'transfer_partners');
  const allRuleIds = [...earning, ...fees, ...exclusions, ...benefits, ...options, ...transfers, ...caps];
  const rules = new Set(allRuleIds);
  if (rules.size !== allRuleIds.length) errors.push('card: rule and benefit IDs must be unique across rule collections');
  const reference = (id: unknown, ids: Set<string>, path: string) => {
    if (typeof id === 'string' && !ids.has(id)) errors.push(`${path}: unknown reference ${id}`);
  };
  const visit = (value: unknown, path: string) => {
    if (Array.isArray(value)) value.forEach((child, i) => visit(child, `${path}[${i}]`));
    else if (object(value)) for (const [key, child] of Object.entries(value)) {
      const ids = key === 'evidence_ids' ? evidence : key === 'document_ids' ? documents : key === 'claim_ids' ? claims : key === 'assumption_ids' ? assumptions : key === 'cap_group_ids' ? caps : key === 'rule_ids' || key === 'applies_to_rule_ids' ? rules : undefined;
      if (ids && Array.isArray(child)) child.forEach((id) => reference(id, ids, `${path}.${key}`));
      if (key === 'parent_cap_group_id') reference(child, caps, `${path}.${key}`);
      if (key === 'document_id' && !path.startsWith('card.audit_and_evidence.documents[')) reference(child, documents, `${path}.${key}`);
      visit(child, `${path}.${key}`);
    }
  };
  visit(record, 'card');
  for (const entry of [...(audit.field_evidence ?? []), ...(audit.sourced_claims ?? [])]) {
    const document = audit.documents?.find((doc) => doc.document_id === entry.document_id);
    if (document && entry.source_url !== document.url) errors.push('audit_and_evidence: document URL does not match claim source');
  }
  for (const entry of audit.field_evidence ?? []) if (entry.path) {
    if (!nodeForPath(entry.path)) errors.push(`field_evidence: unsupported path ${entry.path}`);
    const current = (!entry.effective_from || !entry.checked_at || entry.effective_from <= entry.checked_at) && (!entry.effective_to || !entry.checked_at || entry.effective_to >= entry.checked_at);
    if (current && entry.status !== 'conflicting' && entry.status !== 'superseded') for (const match of entry.path.matchAll(/\[[a-z0-9-]+\]/g)) {
      const itemPath = entry.path.slice(0, match.index! + match[0].length);
      if (recordPath(record, itemPath) === undefined) errors.push(`field_evidence: unknown stable item reference ${itemPath}`);
    }
  }
  const validatePathReference = (path: string, label: string) => {
    if (!nodeForPath(path)) errors.push(`${label}: unsupported path ${path}`);
    for (const match of path.matchAll(/\[[a-z0-9-]+\]/g)) {
      const itemPath = path.slice(0, match.index! + match[0].length);
      if (recordPath(record, itemPath) === undefined) errors.push(`${label}: unknown stable item reference ${itemPath}`);
    }
  };
  for (const assumption of record.valuation_model.assumptions ?? []) {
    validatePathReference(assumption.target_path, 'assumptions.target_path');
    if ((assumption.unit === 'percentage_points' || assumption.target_path.endsWith('_pct')) && typeof assumption.value === 'number' && (assumption.value < 0 || assumption.value > 100)) errors.push('assumptions: percentage points must be between 0 and 100');
  }
  for (const detail of record.valuation_model.calculation_details ?? []) {
    if (!detail.output_path.startsWith('valuation_model.') || !nodeForPath(detail.output_path)) errors.push(`calculation_details: unsupported output_path ${detail.output_path}`);
    for (const path of detail.input_paths) validatePathReference(path, 'calculation_details.input_paths');
  }
  for (const cap of record.rewards.cap_groups ?? []) {
    for (const id of cap.applies_to_rule_ids) if (!earning.has(id)) errors.push(`cap_groups: unknown earning rule reference ${id}`);
    const seen = new Set([cap.cap_group_id]);
    let parent = cap.parent_cap_group_id;
    while (parent) {
      if (seen.has(parent)) { errors.push(`cap_groups: cyclic parent reference ${parent}`); break; }
      seen.add(parent);
      parent = record.rewards.cap_groups?.find((candidate) => candidate.cap_group_id === parent)?.parent_cap_group_id ?? null;
    }
  }
}

/** Overlays may add official field facts, never identifiers or fabricated audit/valuation totals. */
export function validateResearchOverlay(value: unknown): string[] {
  const errors: string[] = [];
  if (!object(value)) return ['overlay: expected an object'];
  const required = ['cardId', 'category', 'checkedAt', 'sources', 'evidence', 'notes'];
  const allowed = [...required, 'documents', 'research_gaps', 'sourced_claims'];
  for (const key of required) if (!Object.hasOwn(value, key)) errors.push(`overlay.${key}: required field missing`);
  for (const key of Object.keys(value)) if (!allowed.includes(key)) errors.push(`overlay.${key}: unsupported field`);
  if (typeof value.cardId !== 'string' || !safeId.test(value.cardId)) errors.push('overlay.cardId: invalid ID');
  if (value.category !== null && !CATEGORY_21.includes(value.category as Category21)) errors.push('overlay.category: unsupported category');
  if (!validDate(value.checkedAt)) errors.push('overlay.checkedAt: invalid date');
  const urls = new Set<string>();
  const gapOnly = Array.isArray(value.evidence) && value.evidence.length === 0 &&
    !(Array.isArray(value.documents) && value.documents.length) && !(Array.isArray(value.sourced_claims) && value.sourced_claims.length) &&
    Array.isArray(value.research_gaps) && value.research_gaps.length > 0;
  if (!Array.isArray(value.sources) || (!value.sources.length && !gapOnly)) errors.push('overlay.sources: at least one official source required unless only unavailable research gaps are recorded');
  else for (const source of value.sources) {
    if (!object(source) || !httpsUrl(source.url) || typeof source.title !== 'string' || !source.title.trim() ||
      Object.keys(source).some((key) => !['url', 'title'].includes(key))) errors.push('overlay.sources: expected HTTPS url and title');
    else urls.add(source.url);
  }
  if (!Array.isArray(value.notes) || value.notes.some((note) => typeof note !== 'string')) errors.push('overlay.notes: expected strings');
  const auditSchema = schema.properties!.audit_and_evidence!.properties!;
  for (const key of ['documents', 'research_gaps', 'sourced_claims']) if (Object.hasOwn(value, key)) schemaErrors(value[key], auditSchema[key]!, `overlay.${key}`, errors);
  const fields = auditSchema.field_evidence!.items!.properties!;
  const evidenceSchema: SchemaNode = { type: 'object', additionalProperties: false, required: ['path', 'value', 'sourceUrl'], properties: {
    path: { type: 'string', minLength: 1 }, value: {}, sourceUrl: { type: 'string' },
    ...Object.fromEntries(['evidence_id', 'document_id', 'quotation', 'locator', 'effective_from', 'effective_to', 'status', 'checked_at', 'reported_value_json'].map((key) => [key, fields[key]!])),
  } };
  if (!Array.isArray(value.evidence)) errors.push('overlay.evidence: expected an array');
  else {
    if (!value.evidence.length && !(Array.isArray(value.sourced_claims) && value.sourced_claims.length) && !(Array.isArray(value.research_gaps) && value.research_gaps.length)) errors.push('overlay.evidence: at least one supported field, research claim or gap required');
    for (const evidence of value.evidence) {
      schemaErrors(evidence, evidenceSchema, 'overlay.evidence', errors);
      if (!object(evidence) || typeof evidence.path !== 'string' || typeof evidence.sourceUrl !== 'string' || !Object.hasOwn(evidence, 'value')) continue;
      if (!urls.has(evidence.sourceUrl)) errors.push(`overlay.${evidence.path}: sourceUrl must be declared in sources`);
      const node = nodeForPath(evidence.path);
      if (!node || (node.type === 'object' && !evidence.path.includes('[')) ||
        /^(schema_version|valuation_model|audit_and_evidence\.(?!official_product_url$|mitc_kfs_pdf_url$|reward_terms_url$|lounge_terms_url$|co_brand_url$|devaluation_history$)|identity\.(id|slug|bank_slug|bank_name|category_21)$)/.test(evidence.path) ||
        /\.pricing(?:$|\.(?!spend_required_to_unlock_inr$|is_transferable_or_resellable$))/.test(evidence.path)) {
        errors.push(`overlay.${evidence.path}: unsupported evidence path`);
        continue;
      }
      schemaErrors(evidence.value, node, `overlay.${evidence.path}`, errors);
      const submittedBenefits = evidence.path === 'benefits_catalog' && Array.isArray(evidence.value) ? evidence.value : /^benefits_catalog\[[^\]]+\]$/.test(evidence.path) ? [evidence.value] : [];
      for (const benefit of submittedBenefits) {
        if (!object(benefit) || !object(benefit.pricing)) continue;
        for (const [key, amount] of Object.entries(benefit.pricing)) if (!['spend_required_to_unlock_inr', 'is_transferable_or_resellable'].includes(key) && amount !== null) errors.push(`overlay.benefits_catalog: editorial pricing ${key} cannot be official evidence`);
      }
      if (evidence.value !== null && /_url$/.test(evidence.path) && !httpsUrl(evidence.value)) errors.push(`overlay.${evidence.path}: official URL must use HTTPS without credentials`);
      if (evidence.path === 'audit_and_evidence.devaluation_history' && Array.isArray(evidence.value)) for (const entry of evidence.value) {
        if (object(entry) && (!httpsUrl(entry.source_url) || !urls.has(entry.source_url))) errors.push(`overlay.${evidence.path}: each history source_url must be a declared HTTPS source`);
      }
    }
  }
  if (errors.length) return errors;
  const overlay = value as unknown as ResearchOverlay;
  const documentIds = new Set<string>();
  const evidenceIds = new Set<string>();
  const claimIds = new Set<string>();
  for (const document of overlay.documents ?? []) {
    if (documentIds.has(document.document_id)) errors.push(`overlay.documents: duplicate ID ${document.document_id}`);
    documentIds.add(document.document_id);
    if (!httpsUrl(document.url) || !urls.has(document.url)) errors.push('overlay.documents: url must be a declared HTTPS source');
  }
  for (const evidence of overlay.evidence) if (evidence.evidence_id) {
    if (evidenceIds.has(evidence.evidence_id)) errors.push(`overlay.evidence: duplicate ID ${evidence.evidence_id}`);
    evidenceIds.add(evidence.evidence_id);
  }
  for (const claim of overlay.sourced_claims ?? []) {
    if (claimIds.has(claim.claim_id)) errors.push(`overlay.sourced_claims: duplicate ID ${claim.claim_id}`);
    claimIds.add(claim.claim_id);
    if (!httpsUrl(claim.source_url) || !urls.has(claim.source_url)) errors.push('overlay.sourced_claims: source_url must be a declared HTTPS source');
  }
  for (const entry of [...overlay.evidence, ...(overlay.sourced_claims ?? [])]) if (entry.document_id) {
    const document = overlay.documents?.find((doc) => doc.document_id === entry.document_id);
    if (!document) errors.push(`overlay: unknown document reference ${entry.document_id}`);
    else if (document.url !== ('sourceUrl' in entry ? entry.sourceUrl : entry.source_url)) errors.push('overlay: document URL does not match claim source');
  }
  for (const gap of overlay.research_gaps ?? []) {
    for (const id of gap.document_ids) if (!documentIds.has(id)) errors.push(`overlay.research_gaps: unknown document reference ${id}`);
    for (const id of gap.evidence_ids ?? []) if (!evidenceIds.has(id)) errors.push(`overlay.research_gaps: unknown evidence reference ${id}`);
    for (const id of gap.claim_ids ?? []) if (!claimIds.has(id)) errors.push(`overlay.research_gaps: unknown claim reference ${id}`);
  }
  return errors;
}

export function assertResearchOverlay(value: unknown): asserts value is ResearchOverlay {
  const errors = validateResearchOverlay(value);
  if (errors.length) throw new Error(`Invalid research overlay:\n${errors.join('\n')}`);
}

function assignPath(record: CardRecordV2, path: string, value: unknown): void {
  const segments = pathSegments(path);
  if (!segments || !nodeForPath(path)) throw new Error(`Unsupported research path ${path}`);
  let target: unknown = record;
  for (const [index, segment] of segments.entries()) {
    if (!object(target)) throw new Error(`Research path parent is unavailable: ${path}`);
    if (segment.id) {
      const items: unknown = target[segment.key];
      const itemIndex = Array.isArray(items) ? items.findIndex((entry) => object(entry) && itemIdKeys.some((key) => entry[key] === segment.id)) : -1;
      if (!Array.isArray(items) || itemIndex < 0) throw new Error(`Research path has unknown stable item ID: ${path}`);
      if (index === segments.length - 1) items[itemIndex] = structuredClone(value);
      else target = items[itemIndex];
    } else if (index === segments.length - 1) target[segment.key] = structuredClone(value);
    else {
      if (target[segment.key] === undefined || target[segment.key] === null) {
        const parentPath = segments.slice(0, index + 1).map((part) => `${part.key}${part.id ? `[${part.id}]` : ''}`).join('.');
        const parentNode = nodeForPath(parentPath)!;
        target[segment.key] = parentNode.properties ? Object.fromEntries((parentNode.required ?? []).map((key) => [key, unknownValue(parentNode.properties![key]!)])) : unknownValue(parentNode);
      }
      target = target[segment.key];
    }
  }
}

const countNulls = (value: unknown): number => value === null ? 1 :
  Array.isArray(value) ? value.reduce<number>((sum, child) => sum + countNulls(child), 0) :
    object(value) ? Object.values(value).reduce<number>((sum, child) => sum + countNulls(child), 0) : 0;

/** Maps only semantically equivalent legacy fields; ambiguous periods/eligibility remain unknown. */
export function enrichCard(card: CardDoc, overlays: readonly ResearchOverlay[] = []): CardRecordV2 {
  const record = createEmptyRecord({ id: card.id, name: card.name, bank_slug: card.issuerId, bank_name: card.issuerName });
  const legacyFields: Record<string, unknown> = {
    'identity.issuer_type': card.issuerKind ?? null,
    'identity.card_type': card.type,
    'identity.network': [...(card.networks ?? [])],
    'identity.tier': card.tier ?? null,
    'identity.co_brand_partner': card.coBrand ?? null,
    'identity.status': card.status === 'unknown' ? null : card.status,
    'identity.is_contactless': card.features?.contactless ?? null,
    'identity.is_upi_enabled': card.features?.upi ?? null,
    'identity.best_for': [...(card.bestFor ?? [])],
    'fees_and_charges.joining_fee_inr': card.fees?.joiningInr ?? null,
    'fees_and_charges.annual_fee_inr': card.fees?.annualInr ?? null,
    'fees_and_charges.annual_fee_waiver_spend_inr': card.fees?.waiverSpendInr ?? null,
    'fees_and_charges.forex_markup_pct': card.fees?.forexPct ?? null,
    'fees_and_charges.interest_rate_monthly_pct': card.interest?.monthlyPct ?? null,
    'fees_and_charges.interest_rate_apr_pct': card.interest?.annualPct ?? null,
    'limits_and_non_credit_fields.international_usage_allowed': card.features?.international ?? null,
    'rewards.unit_name': card.rewards?.currency ?? null,
    'rewards.base_earn_raw': card.rewards?.baseText ?? null,
    'rewards.base_reward_pct': card.rewards?.basePct ?? null,
    'eligibility_and_application.official_apply_url': card.links?.apply ?? null,
    'audit_and_evidence.official_product_url': card.links?.product ?? null,
    'audit_and_evidence.mitc_kfs_pdf_url': card.links?.mitc ?? card.links?.kfs ?? null,
  };
  record.audit_and_evidence.field_evidence = [];
  for (const [path, value] of Object.entries(legacyFields)) {
    assignPath(record, path, value);
    if (value !== null && (!Array.isArray(value) || value.length)) record.audit_and_evidence.field_evidence.push({
      path, source_url: null, checked_at: null, source_kind: 'legacy', note: 'Mapped from the preserved catalog, not reverified against an official source.',
    });
  }
  record.audit_and_evidence.legacy_provenance = {
    origin: card.origin ?? null, last_verified: card.lastVerified ?? null, confidence: card.confidence ?? null,
    filled_from_legacy: card.filledFromLegacy ?? null, sources: [...(card.sources ?? [])],
  };
  record.audit_and_evidence.notes.push('Legacy fields are retained separately from official field evidence. Empty arrays and null values do not establish absence or zero value.');
  if (card.fees?.waiverText) record.audit_and_evidence.notes.push(`Legacy fee waiver wording: ${card.fees.waiverText}`);
  if (card.eligibility?.notes?.length) record.audit_and_evidence.notes.push(...card.eligibility.notes.map((note) => `Legacy eligibility: ${note}`));
  if (card.lounge?.notes?.length) record.audit_and_evidence.notes.push(...card.lounge.notes.map((note) => `Legacy lounge: ${note}`));
  const candidates = new Map<string, { evidence: ResearchOverlay['evidence'][number]; metadata: NonNullable<CardRecordV2['audit_and_evidence']['field_evidence']>[number] }[]>();
  const asOf = overlays.reduce((latest, overlay) => overlay.checkedAt > latest ? overlay.checkedAt : latest, '');
  for (const overlay of overlays) {
    assertResearchOverlay(overlay);
    if (overlay.cardId !== card.id) throw new Error(`Research overlay card ID ${overlay.cardId} does not match ${card.id}`);
    record.identity.category_21 ??= overlay.category;
    if (overlay.documents?.length) {
      record.audit_and_evidence.documents ??= [];
      for (const document of overlay.documents) {
        const previous = record.audit_and_evidence.documents.find((entry) => entry.document_id === document.document_id);
        if (previous && JSON.stringify(previous) !== JSON.stringify(document)) throw new Error(`Conflicting document identity ${document.document_id}`);
        if (!previous) record.audit_and_evidence.documents.push(structuredClone(document));
      }
    }
    if (overlay.research_gaps?.length) (record.audit_and_evidence.research_gaps ??= []).push(...structuredClone(overlay.research_gaps));
    if (overlay.sourced_claims?.length) (record.audit_and_evidence.sourced_claims ??= []).push(...structuredClone(overlay.sourced_claims));
    for (const supplied of overlay.evidence) {
      const document = overlay.documents?.find((entry) => entry.document_id === supplied.document_id);
      const evidence = document ? { ...supplied, effective_from: supplied.effective_from ?? document.effective_from, effective_to: supplied.effective_to ?? document.effective_to } : supplied;
      const { path, sourceUrl, value: reportedValue, checked_at, ...quotation } = evidence;
      const metadata = { path, source_url: sourceUrl, checked_at: checked_at ?? overlay.checkedAt, source_kind: 'official' as const,
        note: overlay.sources.find((source) => source.url === sourceUrl)?.title ?? null, ...quotation,
        ...(evidence.evidence_id || evidence.document_id || evidence.quotation || evidence.status || evidence.effective_from || evidence.effective_to
          ? { reported_value_json: evidence.reported_value_json ?? JSON.stringify(reportedValue) } : {}) };
      record.audit_and_evidence.field_evidence.push(metadata);
      const entries = candidates.get(path) ?? [];
      entries.push({ evidence, metadata });
      candidates.set(path, entries);
    }
    record.audit_and_evidence.notes.push(...overlay.notes);
  }
  // Parent arrays precede stable-ID child paths; history and conflicting quotations remain visible.
  for (const [path, entries] of [...candidates].sort(([a], [b]) => a.length - b.length)) {
    const applicable = (evidence: ResearchOverlay['evidence'][number]) => evidence.status !== 'superseded' &&
      (!evidence.effective_from || evidence.effective_from <= asOf) && (!evidence.effective_to || evidence.effective_to >= asOf);
    const active = entries.filter(({ evidence }) => applicable(evidence));
    for (const [parentPath, parentEntries] of candidates) {
      if (!path.startsWith(`${parentPath}.`) && !path.startsWith(`${parentPath}[`)) continue;
      for (const parent of parentEntries) if (applicable(parent.evidence)) {
        const parentValue = recordPath({ value: parent.evidence.value } as unknown as CardRecordV2, `value${path.slice(parentPath.length)}`);
        if (parentValue !== undefined && parentValue !== null) active.push({ evidence: { ...parent.evidence, path, value: parentValue }, metadata: parent.metadata });
      }
    }
    const declaredConflict = record.audit_and_evidence.research_gaps?.some((gap) => gap.status === 'conflicting' && gap.paths.some((gapPath) => path === gapPath || path.startsWith(`${gapPath}.`) || path.startsWith(`${gapPath}[`)));
    const conflicting = declaredConflict || active.some(({ evidence }) => evidence.status === 'conflicting') || new Set(active.map(({ evidence }) => JSON.stringify(evidence.value))).size > 1;
    if (conflicting) {
      for (const entry of active) entry.metadata.status = 'conflicting';
      (record.audit_and_evidence.research_gaps ??= []).push({ paths: [path], topic: 'Conflicting issuer facts', status: 'conflicting',
        reason: `No current fact selected. Claims: ${active.map(({ evidence }) => `${evidence.sourceUrl}: ${JSON.stringify(evidence.value)}`).join('; ')}`,
        document_ids: [...new Set(active.flatMap(({ evidence }) => evidence.document_id ? [evidence.document_id] : []))],
        evidence_ids: active.flatMap(({ evidence }) => evidence.evidence_id ? [evidence.evidence_id] : []),
      });
      const node = nodeForPath(path)!;
      if (path.includes('[') && recordPath(record, path) === undefined) continue;
      // Identity labels remain catalog identity, not a selected disputed issuer fact.
      if (node.type !== 'string') assignPath(record, path, unknownValue(node));
    } else if (active.length) assignPath(record, path, active[0]!.evidence.value);
    for (const entry of entries) if (entry.evidence.status !== 'conflicting' && entry.evidence.effective_to && entry.evidence.effective_to < asOf) entry.metadata.status = 'superseded';
  }
  for (const claim of record.audit_and_evidence.sourced_claims ?? []) if (claim.status === 'conflicting' &&
    !record.audit_and_evidence.research_gaps?.some((gap) => gap.claim_ids?.includes(claim.claim_id))) {
    (record.audit_and_evidence.research_gaps ??= []).push({ paths: [...claim.paths], topic: claim.topic, status: 'conflicting',
      reason: claim.reason ?? 'Conflicting source claim retained without selecting an issuer fact.', document_ids: claim.document_id ? [claim.document_id] : [], claim_ids: [claim.claim_id] });
  }
  // A research gap is not absence. Clear unverified legacy facts in its scope, while an
  // independent current official fact survives unless the gap explicitly reports a conflict.
  for (const gap of record.audit_and_evidence.research_gaps ?? []) {
    const affected = new Set<string>();
    for (const gapPath of gap.paths) {
      if (nodeForPath(gapPath)) affected.add(gapPath);
      for (const path of [...Object.keys(legacyFields), ...candidates.keys()]) {
        if (path === gapPath || path.startsWith(`${gapPath}.`) || path.startsWith(`${gapPath}[`)) affected.add(path);
      }
    }
    for (const path of affected) {
      if (/^(schema_version|valuation_model|audit_and_evidence)(\.|$)/.test(path) || /^identity\.(id|slug|name|bank_slug|bank_name)$/.test(path)) continue;
      const node = nodeForPath(path);
      if (!node || node.type === 'object' || node.type === 'string' || (path.includes('[') && recordPath(record, path) === undefined)) continue;
      const supported = record.audit_and_evidence.field_evidence.some((entry) => entry.source_kind === 'official' && entry.path &&
        (entry.path === path || path.startsWith(`${entry.path}.`) || path.startsWith(`${entry.path}[`)) &&
        entry.status !== 'conflicting' && entry.status !== 'superseded' &&
        (!entry.effective_from || entry.effective_from <= asOf) && (!entry.effective_to || entry.effective_to >= asOf));
      if (gap.status === 'conflicting' || !supported) {
        assignPath(record, path, unknownValue(node));
        if (gap.status === 'conflicting') for (const entry of record.audit_and_evidence.field_evidence) {
          if (entry.source_kind === 'official' && entry.path === path) entry.status = 'conflicting';
        }
      }
    }
  }
  if (overlays.length) record.audit_and_evidence.notes.push('Official review is field-specific; the record as a whole is not claimed fully verified. Category is editorial classification.');
  if (card.detail) {
    assertCardRecord(card.detail);
    if (card.detail.identity.id !== card.id || card.detail.identity.bank_slug !== card.issuerId) throw new Error(`Existing detail identity does not preserve ${card.id}`);
    // Source records currently use the legacy shape. Never silently discard a future complete record.
    throw new Error(`Source card ${card.id} already has detail; explicit source-record review is required before enriching it again`);
  }
  assertCardRecord(record);
  const discrepancies = checkScenarios(record);
  if (discrepancies.length) throw new Error(`Unsupported valuation totals for ${card.id}: ${discrepancies.join('; ')}`);
  record.valuation_model.scenarios = computeScenarios(record);
  record.audit_and_evidence.null_fields_count = 0;
  record.audit_and_evidence.null_fields_count = countNulls(record);
  assertCardRecord(record);
  return record;
}

/** Checks IDs and exact legacy payload preservation before any generated asset is replaced. */
export function assertCatalogPreserved(source: readonly CardDoc[], enriched: readonly CardDoc[]): void {
  if (source.length !== enriched.length) throw new Error('Catalog preservation failed: row count changed');
  const originals = new Map<string, CardDoc>();
  for (const card of source) {
    if (typeof card.id !== 'string' || !safeId.test(card.id) || typeof card.issuerId !== 'string' || !safeId.test(card.issuerId)) throw new Error('Catalog has an invalid card or issuer ID');
    if (originals.has(card.id)) throw new Error(`Duplicate card ID: ${card.id}`);
    originals.set(card.id, card);
  }
  const observed = new Set<string>();
  for (const card of enriched) {
    if (observed.has(card.id)) throw new Error(`Duplicate enriched card ID: ${card.id}`);
    observed.add(card.id);
    const original = originals.get(card.id);
    if (!original) throw new Error(`Catalog preservation failed: unexpected ID ${card.id}`);
    const { detail: _oldDetail, ...before } = original;
    const { detail, ...after } = card;
    if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error(`Catalog preservation failed: legacy fields changed for ${card.id}`);
    if (!detail) throw new Error(`Catalog preservation failed: missing detail for ${card.id}`);
    assertCardRecord(detail);
    if (detail.identity.id !== card.id || detail.identity.bank_slug !== card.issuerId) throw new Error(`Catalog preservation failed: detail identity mismatch for ${card.id}`);
  }
}

export interface EnrichmentQueueEntry {
  cardId: string;
  issuerId: string;
  status: 'official-fields-added' | 'needs-official-research';
  category: Category21 | null;
  categories: Category21[];
  checkedAt: string | null;
  officialFieldCount: number;
  nullFieldsCount: number | null;
}

export function createResearchQueues(cards: readonly CardDoc[], overlays: readonly ResearchOverlay[]) {
  const full: EnrichmentQueueEntry[] = cards.map((card) => {
    const matches = overlays.filter((overlay) => overlay.cardId === card.id);
    const checkedAt = matches.map((overlay) => overlay.checkedAt).sort().at(-1) ?? null;
    const officialFieldCount = new Set((card.detail?.audit_and_evidence.field_evidence ?? []).filter((entry) =>
      entry.source_kind === 'official' && entry.status !== 'conflicting' && entry.status !== 'superseded' &&
      (!entry.effective_from || (checkedAt !== null && entry.effective_from <= checkedAt)) &&
      (!entry.effective_to || (checkedAt !== null && entry.effective_to >= checkedAt))
    ).map((entry) => entry.path)).size;
    return { cardId: card.id, issuerId: card.issuerId, status: officialFieldCount ? 'official-fields-added' : 'needs-official-research',
      category: card.detail?.identity.category_21 ?? null, categories: officialFieldCount ? [...new Set(matches.flatMap((overlay) => overlay.category === null ? [] : [overlay.category]))] : [],
      checkedAt,
      officialFieldCount,
      nullFieldsCount: card.detail?.audit_and_evidence.null_fields_count ?? null };
  });
  const categories = CATEGORY_21.map((category) => {
    const matches = full.filter((entry) => entry.categories.includes(category));
    return { category, label: CATEGORY_21_LABELS[category], status: matches.length ? 'official-starter-added' : 'needs-official-starter',
      cardIds: matches.map((entry) => entry.cardId), remainingCatalogIds: full.filter((entry) => entry.category === category && !matches.includes(entry)).map((entry) => entry.cardId) };
  });
  return { full, categories };
}
