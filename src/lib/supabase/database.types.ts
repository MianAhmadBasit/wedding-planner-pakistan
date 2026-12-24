
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "activity_logs": {
                  Row: {
                    "action": string,"actor_user_id": string | null,"created_at": string,"entity_id": string | null,"entity_type": string,"id": string,"metadata_json": NonNullable<Json>,"summary": string | null,"wedding_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_user_id"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_type": string,"id"?: string,"metadata_json"?: NonNullable<Json>,"summary"?: string | null,"wedding_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_user_id"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string,"id"?: string,"metadata_json"?: NonNullable<Json>,"summary"?: string | null,"wedding_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"booking_instalments": {
                  Row: {
                    "amount": number,"booking_id": string,"created_at": string,"due_date": string | null,"id": string,"kind": Database["public"]['Enums']["instalment_kind"],"label": string,"wedding_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"booking_id": string,"created_at"?: string,"due_date"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["instalment_kind"],"label": string,"wedding_id": string
                  }
                  Update: {
                    "amount"?: number,"booking_id"?: string,"created_at"?: string,"due_date"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["instalment_kind"],"label"?: string,"wedding_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "booking_instalments_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "booking_balances"
      referencedColumns: ["booking_id"]
    },{
      foreignKeyName: "booking_instalments_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "booking_instalments_wedding_id_fkey"
      columns: ["wedding_id"]
isOneToOne: false
      referencedRelation: "weddings"
      referencedColumns: ["id"]
    }
                  ]
                },"bookings": {
                  Row: {
                    "agreed_amount": number,"category_id": string,"confirmed_at": string | null,"created_at": string,"created_by": string | null,"currency": string,"event_id": string | null,"id": string,"notes": string | null,"quotation_id": string | null,"service_date": string | null,"status": Database["public"]['Enums']["booking_status"],"title": string,"updated_at": string,"vendor_business_id": string | null,"vendor_name": string,"vendor_phone": string | null,"wedding_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agreed_amount": number,"category_id": string,"confirmed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"event_id"?: string | null,"id"?: string,"notes"?: string | null,"quotation_id"?: string | null,"service_date"?: string | null,"status"?: Database["public"]['Enums']["booking_status"],"title": string,"updated_at"?: string,"vendor_business_id"?: string | null,"vendor_name": string,"vendor_phone"?: string | null,"wedding_id": string
                  }
                  Update: {
                    "agreed_amount"?: number,"category_id"?: string,"confirmed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"event_id"?: string | null,"id"?: string,"notes"?: string | null,"quotation_id"?: string | null,"service_date"?: string | null,"status"?: Database["public"]['Enums']["booking_status"],"title"?: string,"updated_at"?: string,"vendor_business_id"?: string | null,"vendor_name"?: string,"vendor_phone"?: string | null,"wedding_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bookings_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "budget_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_vendor_business_id_fkey"
      columns: ["vendor_business_id"]
isOneToOne: false
      referencedRelation: "vendor_businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_wedding_id_fkey"
      columns: ["wedding_id"]
isOneToOne: false
      referencedRelation: "weddings"
      referencedColumns: ["id"]
    }
                  ]
                },"budget_categories": {
                  Row: {
                    "category_type": Database["public"]['Enums']["category_type"],"created_at": string,"estimated_amount": number | null,"id": string,"is_priority": boolean,"name": string,"planned_amount": number,"service_category_id": string | null,"sort_order": number,"updated_at": string,"wedding_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_type"?: Database["public"]['Enums']["category_type"],"created_at"?: string,"estimated_amount"?: number | null,"id"?: string,"is_priority"?: boolean,"name": string,"planned_amount"?: number,"service_category_id"?: string | null,"sort_order"?: number,"updated_at"?: string,"wedding_id": string
                  }
                  Update: {
                    "category_type"?: Database["public"]['Enums']["category_type"],"created_at"?: string,"estimated_amount"?: number | null,"id"?: string,"is_priority"?: boolean,"name"?: string,"planned_amount"?: number,"service_category_id"?: string | null,"sort_order"?: number,"updated_at"?: string,"wedding_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "budget_categories_service_category_id_fkey"
      columns: ["service_category_id"]
isOneToOne: false
      referencedRelation: "service_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "budget_categories_wedding_id_fkey"
      columns: ["wedding_id"]
isOneToOne: false
      referencedRelation: "weddings"
      referencedColumns: ["id"]
    }
                  ]
                },"budget_estimate_snapshots": {
                  Row: {
                    "assumptions_json": NonNullable<Json>,"created_at": string,"created_by": string | null,"estimated_total": number,"id": string,"lines_json": NonNullable<Json>,"version": number,"wedding_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assumptions_json": NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"estimated_total": number,"id"?: string,"lines_json": NonNullable<Json>,"version": number,"wedding_id": string
                  }
                  Update: {
                    "assumptions_json"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"estimated_total"?: number,"id"?: string,"lines_json"?: NonNullable<Json>,"version"?: number,"wedding_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "budget_estimate_snapshots_wedding_id_fkey"
      columns: ["wedding_id"]
isOneToOne: false
      referencedRelation: "weddings"
      referencedColumns: ["id"]
    }
                  ]
                },"cities": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"is_fallback": boolean,"name": string,"province": string | null,"slug": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"is_fallback"?: boolean,"name": string,"province"?: string | null,"slug": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"is_fallback"?: boolean,"name"?: string,"province"?: string | null,"slug"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"events": {
                  Row: {
                    "created_at": string,"ends_at": string | null,"event_budget": number | null,"event_type": Database["public"]['Enums']["event_type"],"guest_count": number | null,"id": string,"notes": string | null,"sort_order": number,"starts_at": string | null,"status": Database["public"]['Enums']["event_status"],"title": string,"updated_at": string,"venue_address": string | null,"venue_name": string | null,"wedding_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_at"?: string | null,"event_budget"?: number | null,"event_type": Database["public"]['Enums']["event_type"],"guest_count"?: number | null,"id"?: string,"notes"?: string | null,"sort_order"?: number,"starts_at"?: string | null,"status"?: Database["public"]['Enums']["event_status"],"title": string,"updated_at"?: string,"venue_address"?: string | null,"venue_name"?: string | null,"wedding_id": string
                  }
                  Update: {
                    "created_at"?: string,"ends_at"?: string | null,"event_budget"?: number | null,"event_type"?: Database["public"]['Enums']["event_type"],"guest_count"?: number | null,"id"?: string,"notes"?: string | null,"sort_order"?: number,"starts_at"?: string | null,"status"?: Database["public"]['Enums']["event_status"],"title"?: string,"updated_at"?: string,"venue_address"?: string | null,"venue_name"?: string | null,"wedding_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_wedding_id_fkey"
      columns: ["wedding_id"]
isOneToOne: false
      referencedRelation: "weddings"
      referencedColumns: ["id"]
    }
                  ]
                },"expenses": {
                  Row: {
                    "amount": number,"cancelled_at": string | null,"category_id": string,"created_at": string,"created_by": string | null,"currency": string,"due_date": string | null,"event_id": string | null,"expense_date": string,"id": string,"notes": string | null,"preferred_method": Database["public"]['Enums']["payment_method"] | null,"title": string,"updated_at": string,"vendor_business_id": string | null,"vendor_name": string | null,"wedding_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"cancelled_at"?: string | null,"category_id": string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"due_date"?: string | null,"event_id"?: string | null,"expense_date"?: string,"id"?: string,"notes"?: string | null,"preferred_method"?: Database["public"]['Enums']["payment_method"] | null,"title": string,"updated_at"?: string,"vendor_business_id"?: string | null,"vendor_name"?: string | null,"wedding_id": string
                  }
                  Update: {
                    "amount"?: number,"cancelled_at"?: string | null,"category_id"?: string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"due_date"?: string | null,"event_id"?: string | null,"expense_date"?: string,"id"?: string,"notes"?: string | null,"preferred_method"?: Database["public"]['Enums']["payment_method"] | null,"title"?: string,"updated_at"?: string,"vendor_business_id"?: string | null,"vendor_name"?: string | null,"wedding_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expenses_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "budget_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_vendor_business_id_fkey"
      columns: ["vendor_business_id"]
isOneToOne: false
      referencedRelation: "vendor_businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_wedding_id_fkey"
      columns: ["wedding_id"]
isOneToOne: false
      referencedRelation: "weddings"
      referencedColumns: ["id"]
    }
                  ]
                },"file_attachments": {
                  Row: {
                    "created_at": string,"file_name": string,"id": string,"mime_type": string,"owner_user_id": string | null,"related_id": string,"related_type": string,"size_bytes": number,"storage_path": string,"wedding_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"file_name": string,"id"?: string,"mime_type": string,"owner_user_id"?: string | null,"related_id": string,"related_type": string,"size_bytes": number,"storage_path": string,"wedding_id": string
                  }
                  Update: {
                    "created_at"?: string,"file_name"?: string,"id"?: string,"mime_type"?: string,"owner_user_id"?: string | null,"related_id"?: string,"related_type"?: string,"size_bytes"?: number,"storage_path"?: string,"wedding_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "file_attachments_wedding_id_fkey"
      columns: ["wedding_id"]
isOneToOne: false
      referencedRelation: "weddings"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"created_at": string,"dedupe_key": string | null,"id": string,"link": string | null,"read_at": string | null,"title": string,"type": string,"user_id": string,"wedding_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"dedupe_key"?: string | null,"id"?: string,"link"?: string | null,"read_at"?: string | null,"title": string,"type": string,"user_id": string,"wedding_id"?: string | null
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"dedupe_key"?: string | null,"id"?: string,"link"?: string | null,"read_at"?: string | null,"title"?: string,"type"?: string,"user_id"?: string,"wedding_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_wedding_id_fkey"
      columns: ["wedding_id"]
isOneToOne: false
      referencedRelation: "weddings"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount": number,"booking_id": string | null,"created_at": string,"created_by": string | null,"currency": string,"direction": Database["public"]['Enums']["payment_direction"],"expense_id": string | null,"id": string,"method": Database["public"]['Enums']["payment_method"],"notes": string | null,"payee_name": string | null,"payee_type": Database["public"]['Enums']["payee_type"],"payer_user_id": string | null,"payment_date": string,"reference": string | null,"status": Database["public"]['Enums']["payment_record_status"],"updated_at": string,"wedding_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"booking_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"direction"?: Database["public"]['Enums']["payment_direction"],"expense_id"?: string | null,"id"?: string,"method"?: Database["public"]['Enums']["payment_method"],"notes"?: string | null,"payee_name"?: string | null,"payee_type"?: Database["public"]['Enums']["payee_type"],"payer_user_id"?: string | null,"payment_date"?: string,"reference"?: string | null,"status"?: Database["public"]['Enums']["payment_record_status"],"updated_at"?: string,"wedding_id": string
                  }
                  Update: {
                    "amount"?: number,"booking_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"direction"?: Database["public"]['Enums']["payment_direction"],"expense_id"?: string | null,"id"?: string,"method"?: Database["public"]['Enums']["payment_method"],"notes"?: string | null,"payee_name"?: string | null,"payee_type"?: Database["public"]['Enums']["payee_type"],"payer_user_id"?: string | null,"payment_date"?: string,"reference"?: string | null,"status"?: Database["public"]['Enums']["payment_record_status"],"updated_at"?: string,"wedding_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "booking_balances"
      referencedColumns: ["booking_id"]
    },{
      foreignKeyName: "payments_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_expense_id_fkey"
      columns: ["expense_id"]
isOneToOne: false
      referencedRelation: "expense_balances"
      referencedColumns: ["expense_id"]
    },{
      foreignKeyName: "payments_expense_id_fkey"
      columns: ["expense_id"]
isOneToOne: false
      referencedRelation: "expenses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_wedding_id_fkey"
      columns: ["wedding_id"]
isOneToOne: false
      referencedRelation: "weddings"
      referencedColumns: ["id"]
    }
                  ]
                },"planner_businesses": {
                  Row: {
                    "business_name": string,"city_id": string | null,"created_at": string,"description": string | null,"email": string | null,"experience_years": number | null,"id": string,"owner_id": string,"phone": string | null,"status": Database["public"]['Enums']["business_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_name": string,"city_id"?: string | null,"created_at"?: string,"description"?: string | null,"email"?: string | null,"experience_years"?: number | null,"id"?: string,"owner_id": string,"phone"?: string | null,"status"?: Database["public"]['Enums']["business_status"],"updated_at"?: string
                  }
                  Update: {
                    "business_name"?: string,"city_id"?: string | null,"created_at"?: string,"description"?: string | null,"email"?: string | null,"experience_years"?: number | null,"id"?: string,"owner_id"?: string,"phone"?: string | null,"status"?: Database["public"]['Enums']["business_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "planner_businesses_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_settings": {
                  Row: {
                    "description": string | null,"key": string,"updated_at": string,"updated_by": string | null,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string | null,"key": string,"updated_at"?: string,"updated_by"?: string | null,"value": NonNullable<Json>
                  }
                  Update: {
                    "description"?: string | null,"key"?: string,"updated_at"?: string,"updated_by"?: string | null,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"price_estimates": {
                  Row: {
                    "category_id": string,"city_id": string,"created_at": string,"created_by": string | null,"currency": string,"effective_from": string,"high_amount": number,"id": string,"is_active": boolean,"is_verified": boolean,"last_reviewed_at": string | null,"low_amount": number,"package_tier": Database["public"]['Enums']["package_tier"],"previous_id": string | null,"source_note": string | null,"superseded_at": string | null,"typical_amount": number,"unit": Database["public"]['Enums']["price_unit"]
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id": string,"city_id": string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"effective_from"?: string,"high_amount": number,"id"?: string,"is_active"?: boolean,"is_verified"?: boolean,"last_reviewed_at"?: string | null,"low_amount": number,"package_tier": Database["public"]['Enums']["package_tier"],"previous_id"?: string | null,"source_note"?: string | null,"superseded_at"?: string | null,"typical_amount": number,"unit": Database["public"]['Enums']["price_unit"]
                  }
                  Update: {
                    "category_id"?: string,"city_id"?: string,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"effective_from"?: string,"high_amount"?: number,"id"?: string,"is_active"?: boolean,"is_verified"?: boolean,"last_reviewed_at"?: string | null,"low_amount"?: number,"package_tier"?: Database["public"]['Enums']["package_tier"],"previous_id"?: string | null,"source_note"?: string | null,"superseded_at"?: string | null,"typical_amount"?: number,"unit"?: Database["public"]['Enums']["price_unit"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "price_estimates_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "service_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "price_estimates_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "price_estimates_previous_id_fkey"
      columns: ["previous_id"]
isOneToOne: false
      referencedRelation: "price_estimates"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "account_type": Database["public"]['Enums']["account_type"],"avatar_url": string | null,"city_id": string | null,"created_at": string,"full_name": string | null,"id": string,"notification_prefs": NonNullable<Json>,"onboarding_completed_at": string | null,"phone": string | null,"preferred_language": Database["public"]['Enums']["app_language"],"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_type"?: Database["public"]['Enums']["account_type"],"avatar_url"?: string | null,"city_id"?: string | null,"created_at"?: string,"full_name"?: string | null,"id": string,"notification_prefs"?: NonNullable<Json>,"onboarding_completed_at"?: string | null,"phone"?: string | null,"preferred_language"?: Database["public"]['Enums']["app_language"],"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "account_type"?: Database["public"]['Enums']["account_type"],"avatar_url"?: string | null,"city_id"?: string | null,"created_at"?: string,"full_name"?: string | null,"id"?: string,"notification_prefs"?: NonNullable<Json>,"onboarding_completed_at"?: string | null,"phone"?: string | null,"preferred_language"?: Database["public"]['Enums']["app_language"],"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    }
                  ]
                },"service_areas": {
                  Row: {
                    "city_id": string,"coverage_notes": string | null,"id": string,"planner_business_id": string | null,"vendor_business_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "city_id": string,"coverage_notes"?: string | null,"id"?: string,"planner_business_id"?: string | null,"vendor_business_id"?: string | null
                  }
                  Update: {
                    "city_id"?: string,"coverage_notes"?: string | null,"id"?: string,"planner_business_id"?: string | null,"vendor_business_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "service_areas_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "service_areas_planner_business_id_fkey"
      columns: ["planner_business_id"]
isOneToOne: false
      referencedRelation: "planner_businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "service_areas_vendor_business_id_fkey"
      columns: ["vendor_business_id"]
isOneToOne: false
      referencedRelation: "vendor_businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"service_categories": {
                  Row: {
                    "applies_per_event": boolean,"created_at": string,"description": string | null,"id": string,"is_active": boolean,"is_contingency": boolean,"is_optional": boolean,"key": string,"name": string,"parent_id": string | null,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "applies_per_event"?: boolean,"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"is_contingency"?: boolean,"is_optional"?: boolean,"key": string,"name": string,"parent_id"?: string | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "applies_per_event"?: boolean,"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"is_contingency"?: boolean,"is_optional"?: boolean,"key"?: string,"name"?: string,"parent_id"?: string | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "service_categories_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "service_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"task_templates": {
                  Row: {
                    "days_before_wedding": number | null,"description": string | null,"id": string,"is_active": boolean,"priority": Database["public"]['Enums']["task_priority"],"sort_order": number,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "days_before_wedding"?: number | null,"description"?: string | null,"id"?: string,"is_active"?: boolean,"priority"?: Database["public"]['Enums']["task_priority"],"sort_order"?: number,"title": string
                  }
                  Update: {
                    "days_before_wedding"?: number | null,"description"?: string | null,"id"?: string,"is_active"?: boolean,"priority"?: Database["public"]['Enums']["task_priority"],"sort_order"?: number,"title"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_roles": {
                  Row: {
                    "created_at": string,"granted_by": string | null,"id": string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"granted_by"?: string | null,"id"?: string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"granted_by"?: string | null,"id"?: string,"role"?: Database["public"]['Enums']["app_role"],"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"vendor_businesses": {
                  Row: {
                    "address": string | null,"business_name": string,"category_id": string | null,"city_id": string | null,"created_at": string,"description": string | null,"email": string | null,"id": string,"owner_id": string,"phone": string | null,"updated_at": string,"verification_status": Database["public"]['Enums']["business_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"business_name": string,"category_id"?: string | null,"city_id"?: string | null,"created_at"?: string,"description"?: string | null,"email"?: string | null,"id"?: string,"owner_id": string,"phone"?: string | null,"updated_at"?: string,"verification_status"?: Database["public"]['Enums']["business_status"]
                  }
                  Update: {
                    "address"?: string | null,"business_name"?: string,"category_id"?: string | null,"city_id"?: string | null,"created_at"?: string,"description"?: string | null,"email"?: string | null,"id"?: string,"owner_id"?: string,"phone"?: string | null,"updated_at"?: string,"verification_status"?: Database["public"]['Enums']["business_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "vendor_businesses_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "service_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vendor_businesses_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    }
                  ]
                },"wedding_invitations": {
                  Row: {
                    "accepted_at": string | null,"accepted_by": string | null,"created_at": string,"email": string,"expires_at": string,"id": string,"invited_by": string | null,"member_role": Database["public"]['Enums']["member_role"],"revoked_at": string | null,"token": string,"wedding_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"email": string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"member_role": Database["public"]['Enums']["member_role"],"revoked_at"?: string | null,"token"?: string,"wedding_id": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"member_role"?: Database["public"]['Enums']["member_role"],"revoked_at"?: string | null,"token"?: string,"wedding_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wedding_invitations_wedding_id_fkey"
      columns: ["wedding_id"]
isOneToOne: false
      referencedRelation: "weddings"
      referencedColumns: ["id"]
    }
                  ]
                },"wedding_members": {
                  Row: {
                    "id": string,"invited_at": string,"invited_by": string | null,"member_role": Database["public"]['Enums']["member_role"],"user_id": string,"wedding_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"invited_at"?: string,"invited_by"?: string | null,"member_role": Database["public"]['Enums']["member_role"],"user_id": string,"wedding_id": string
                  }
                  Update: {
                    "id"?: string,"invited_at"?: string,"invited_by"?: string | null,"member_role"?: Database["public"]['Enums']["member_role"],"user_id"?: string,"wedding_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wedding_members_wedding_id_fkey"
      columns: ["wedding_id"]
isOneToOne: false
      referencedRelation: "weddings"
      referencedColumns: ["id"]
    }
                  ]
                },"wedding_tasks": {
                  Row: {
                    "assigned_to": string | null,"completed_at": string | null,"created_at": string,"created_by": string | null,"description": string | null,"due_date": string | null,"event_id": string | null,"id": string,"notes": string | null,"priority": Database["public"]['Enums']["task_priority"],"sort_order": number,"status": Database["public"]['Enums']["task_status"],"title": string,"updated_at": string,"wedding_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"due_date"?: string | null,"event_id"?: string | null,"id"?: string,"notes"?: string | null,"priority"?: Database["public"]['Enums']["task_priority"],"sort_order"?: number,"status"?: Database["public"]['Enums']["task_status"],"title": string,"updated_at"?: string,"wedding_id": string
                  }
                  Update: {
                    "assigned_to"?: string | null,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"due_date"?: string | null,"event_id"?: string | null,"id"?: string,"notes"?: string | null,"priority"?: Database["public"]['Enums']["task_priority"],"sort_order"?: number,"status"?: Database["public"]['Enums']["task_status"],"title"?: string,"updated_at"?: string,"wedding_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wedding_tasks_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wedding_tasks_wedding_id_fkey"
      columns: ["wedding_id"]
isOneToOne: false
      referencedRelation: "weddings"
      referencedColumns: ["id"]
    }
                  ]
                },"weddings": {
                  Row: {
                    "city_id": string | null,"contingency_pct": number | null,"created_at": string,"currency": string,"custom_city_name": string | null,"date_is_approximate": boolean,"guest_count": number,"id": string,"near_threshold_pct": number | null,"owner_user_id": string,"planner_business_id": string | null,"status": Database["public"]['Enums']["wedding_status"],"style": Database["public"]['Enums']["package_tier"],"title": string,"total_budget": number,"updated_at": string,"wedding_date": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "city_id"?: string | null,"contingency_pct"?: number | null,"created_at"?: string,"currency"?: string,"custom_city_name"?: string | null,"date_is_approximate"?: boolean,"guest_count"?: number,"id"?: string,"near_threshold_pct"?: number | null,"owner_user_id": string,"planner_business_id"?: string | null,"status"?: Database["public"]['Enums']["wedding_status"],"style"?: Database["public"]['Enums']["package_tier"],"title": string,"total_budget"?: number,"updated_at"?: string,"wedding_date"?: string | null
                  }
                  Update: {
                    "city_id"?: string | null,"contingency_pct"?: number | null,"created_at"?: string,"currency"?: string,"custom_city_name"?: string | null,"date_is_approximate"?: boolean,"guest_count"?: number,"id"?: string,"near_threshold_pct"?: number | null,"owner_user_id"?: string,"planner_business_id"?: string | null,"status"?: Database["public"]['Enums']["wedding_status"],"style"?: Database["public"]['Enums']["package_tier"],"title"?: string,"total_budget"?: number,"updated_at"?: string,"wedding_date"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "weddings_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "weddings_planner_business_id_fkey"
      columns: ["planner_business_id"]
isOneToOne: false
      referencedRelation: "planner_businesses"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "booking_balances": {
                  Row: {
                    "agreed_amount": number,"balance": number | null,"booking_id": string,"category_id": string,"event_id": string | null,"first_due": string | null,"is_committed": boolean | null,"net_paid": number | null,"paid_gross": number,"refunded": number,"status": Database["public"]['Enums']["booking_status"],"title": string,"vendor_name": string,"wedding_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "bookings_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "budget_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_wedding_id_fkey"
      columns: ["wedding_id"]
isOneToOne: false
      referencedRelation: "weddings"
      referencedColumns: ["id"]
    }
                  ]
                },"booking_instalment_status": {
                  Row: {
                    "allocated_paid": number | null,"amount": number,"booking_id": string,"booking_status": Database["public"]['Enums']["booking_status"],"booking_title": string,"due_date": string | null,"instalment_id": string,"kind": Database["public"]['Enums']["instalment_kind"],"label": string,"payment_status": string | null,"remaining": number | null,"vendor_name": string,"wedding_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "booking_instalments_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "booking_balances"
      referencedColumns: ["booking_id"]
    },{
      foreignKeyName: "booking_instalments_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "booking_instalments_wedding_id_fkey"
      columns: ["wedding_id"]
isOneToOne: false
      referencedRelation: "weddings"
      referencedColumns: ["id"]
    }
                  ]
                },"expense_balances": {
                  Row: {
                    "amount": number,"balance": number | null,"cancelled_at": string | null,"category_id": string,"due_date": string | null,"event_id": string | null,"expense_id": string,"net_paid": number | null,"paid_gross": number,"payment_status": string | null,"refunded": number,"title": string,"wedding_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "expenses_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "budget_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_wedding_id_fkey"
      columns: ["wedding_id"]
isOneToOne: false
      referencedRelation: "weddings"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "accept_wedding_invitation":
{ Args: { "p_token": string }; Returns: string
                           },
"admin_deactivate_price":
{ Args: { "p_id": string }; Returns: undefined
                           },
"admin_list_users":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_search"?: string }; Returns: {
              "account_type": Database["public"]['Enums']["account_type"],"created_at": string,"email": string,"full_name": string,"id": string,"last_sign_in_at": string,"roles": (Database["public"]['Enums']["app_role"])[],"total_count": number
            }[]
                           },
"admin_mark_price_reviewed":
{ Args: { "p_id": string }; Returns: undefined
                           },
"admin_platform_stats":
{ Args: Record<PropertyKey, never>; Returns: {
              "active_price_records": number,"active_weddings": number,"approved_planners": number,"pending_planners": number,"pending_vendors": number,"prices_needing_review": number,"total_users": number,"unverified_price_records": number,"verified_vendors": number
            }[]
                           },
"admin_save_price_estimate":
{ Args: { "p_category_id": string,"p_city_id": string,"p_effective_from": string,"p_high": number,"p_is_verified": boolean,"p_low": number,"p_package_tier": Database["public"]['Enums']["package_tier"],"p_previous_id": string,"p_source_note": string,"p_typical": number,"p_unit": Database["public"]['Enums']["price_unit"] }; Returns: string
                           },
"admin_set_business_status":
{ Args: { "p_id": string,"p_kind": string,"p_status": Database["public"]['Enums']["business_status"] }; Returns: undefined
                           },
"admin_set_user_role":
{ Args: { "p_grant": boolean,"p_role": Database["public"]['Enums']["app_role"],"p_user_id": string }; Returns: undefined
                           },
"complete_onboarding":
{ Args: { "p_account_type": Database["public"]['Enums']["account_type"],"p_city_id": string,"p_full_name": string,"p_language": Database["public"]['Enums']["app_language"],"p_phone": string }; Returns: undefined
                           },
"create_wedding":
{ Args: { "p_city_id": string,"p_custom_city_name": string,"p_date_is_approximate": boolean,"p_events": Json,"p_guest_count": number,"p_style": Database["public"]['Enums']["package_tier"],"p_title": string,"p_total_budget": number,"p_wedding_date": string }; Returns: string
                           },
"get_wedding_invitation":
{ Args: { "p_token": string }; Returns: {
              "expires_at": string,"inviter_name": string,"is_valid": boolean,"member_role": Database["public"]['Enums']["member_role"],"wedding_id": string,"wedding_title": string
            }[]
                           },
"refresh_my_notifications":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"reorder_events":
{ Args: { "p_event_ids": (string)[],"p_wedding_id": string }; Returns: undefined
                           },
"save_budget_estimate":
{ Args: { "p_apply_to_plan": boolean,"p_assumptions": Json,"p_estimated_total": number,"p_lines": Json,"p_wedding_id": string }; Returns: number
                           },
"wedding_category_summary":
{ Args: { "p_wedding_id": string }; Returns: {
              "actual": number,"category_id": string,"category_type": Database["public"]['Enums']["category_type"],"committed": number,"estimated": number,"has_dependants": boolean,"is_priority": boolean,"name": string,"outstanding": number,"paid": number,"planned": number,"projected": number,"service_category_key": string,"sort_order": number
            }[]
                           },
"wedding_event_summary":
{ Args: { "p_wedding_id": string }; Returns: {
              "actual": number,"committed": number,"event_budget": number,"event_id": string,"event_type": Database["public"]['Enums']["event_type"],"guest_count": number,"paid": number,"sort_order": number,"starts_at": string,"status": Database["public"]['Enums']["event_status"],"title": string
            }[]
                           },
"wedding_financial_summary":
{ Args: { "p_wedding_id": string }; Returns: {
              "actual_expense_total": number,"committed_total": number,"estimated_total": number,"health": string,"near_threshold_pct": number,"outstanding_total": number,"paid_total": number,"planned_total": number,"projected_total": number,"remaining_budget": number,"total_budget": number,"unallocated": number
            }[]
                           },
"wedding_payments_due":
{ Args: { "p_days"?: number,"p_wedding_id": string }; Returns: {
              "booking_id": string,"due_date": string,"expense_id": string,"payment_status": string,"remaining": number,"source": string,"source_id": string,"title": string,"vendor_name": string
            }[]
                           }
          }
          Enums: {
            "account_type": "customer"|"planner"|"vendor","app_language": "en"|"ur","app_role": "customer"|"planner"|"vendor"|"admin","booking_status": "enquiry"|"quotation_sent"|"negotiation"|"confirmed"|"completed"|"cancelled","business_status": "pending"|"approved"|"rejected"|"suspended","category_type": "system"|"custom","event_status": "draft"|"planning"|"confirmed"|"completed"|"cancelled","event_type": "engagement"|"dholki"|"mayun"|"mehndi"|"baraat"|"nikah"|"walima"|"reception"|"custom","instalment_kind": "deposit"|"instalment"|"final","member_role": "owner"|"editor"|"viewer","package_tier": "simple"|"standard"|"premium"|"luxury","payee_type": "vendor"|"planner"|"other","payment_direction": "payment"|"refund","payment_method": "cash"|"bank_transfer"|"cheque"|"card"|"mobile_wallet"|"other","payment_record_status": "completed"|"cancelled","price_unit": "per_guest"|"per_event"|"per_hour"|"per_day"|"per_item"|"package","task_priority": "low"|"medium"|"high","task_status": "todo"|"in_progress"|"done","wedding_status": "planning"|"completed"|"cancelled"|"archived"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "account_type": ["customer", "planner", "vendor"],"app_language": ["en", "ur"],"app_role": ["customer", "planner", "vendor", "admin"],"booking_status": ["enquiry", "quotation_sent", "negotiation", "confirmed", "completed", "cancelled"],"business_status": ["pending", "approved", "rejected", "suspended"],"category_type": ["system", "custom"],"event_status": ["draft", "planning", "confirmed", "completed", "cancelled"],"event_type": ["engagement", "dholki", "mayun", "mehndi", "baraat", "nikah", "walima", "reception", "custom"],"instalment_kind": ["deposit", "instalment", "final"],"member_role": ["owner", "editor", "viewer"],"package_tier": ["simple", "standard", "premium", "luxury"],"payee_type": ["vendor", "planner", "other"],"payment_direction": ["payment", "refund"],"payment_method": ["cash", "bank_transfer", "cheque", "card", "mobile_wallet", "other"],"payment_record_status": ["completed", "cancelled"],"price_unit": ["per_guest", "per_event", "per_hour", "per_day", "per_item", "package"],"task_priority": ["low", "medium", "high"],"task_status": ["todo", "in_progress", "done"],"wedding_status": ["planning", "completed", "cancelled", "archived"]
          }
        }
} as const
