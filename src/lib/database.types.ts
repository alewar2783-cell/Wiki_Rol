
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
            "agent_connections": {
                  Row: {
                    "client_id": string,"conversation_requests": number,"created_at": string,"expires_at": string,"id": string,"last_used_at": string | null,"minute_requests": number,"minute_started_at": string | null,"name": string,"revoked_at": string | null,"scopes": (string)[],"user_id": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"conversation_requests"?: number,"created_at"?: string,"expires_at": string,"id"?: string,"last_used_at"?: string | null,"minute_requests"?: number,"minute_started_at"?: string | null,"name": string,"revoked_at"?: string | null,"scopes": (string)[],"user_id": string,"world_id": string
                  }
                  Update: {
                    "client_id"?: string,"conversation_requests"?: number,"created_at"?: string,"expires_at"?: string,"id"?: string,"last_used_at"?: string | null,"minute_requests"?: number,"minute_started_at"?: string | null,"name"?: string,"revoked_at"?: string | null,"scopes"?: (string)[],"user_id"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "agent_connections_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"anchors": {
                  Row: {
                    "container_page_id": string,"created_at": string,"created_by": string | null,"eff_owner_user_id": string | null,"eff_visibility": Database["public"]['Enums']["visibility_level"],"eff_visible_to": (string)[],"id": string,"position": string,"target_board_id": string | null,"target_dungeon_id": string | null,"target_map_id": string | null,"target_page_id": string | null,"visibility": Database["public"]['Enums']["visibility_level"] | null,"visible_to": (string)[],"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "container_page_id": string,"created_at"?: string,"created_by"?: string | null,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"id"?: string,"position"?: string,"target_board_id"?: string | null,"target_dungeon_id"?: string | null,"target_map_id"?: string | null,"target_page_id"?: string | null,"visibility"?: Database["public"]['Enums']["visibility_level"] | null,"visible_to"?: (string)[],"world_id": string
                  }
                  Update: {
                    "container_page_id"?: string,"created_at"?: string,"created_by"?: string | null,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"id"?: string,"position"?: string,"target_board_id"?: string | null,"target_dungeon_id"?: string | null,"target_map_id"?: string | null,"target_page_id"?: string | null,"visibility"?: Database["public"]['Enums']["visibility_level"] | null,"visible_to"?: (string)[],"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "anchors_container_page_id_world_id_fkey"
      columns: ["container_page_id","world_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "anchors_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "anchors_target_board_id_world_id_fkey"
      columns: ["target_board_id","world_id"]
isOneToOne: false
      referencedRelation: "boards"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "anchors_target_dungeon_id_world_id_fkey"
      columns: ["target_dungeon_id","world_id"]
isOneToOne: false
      referencedRelation: "dungeons"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "anchors_target_page_id_world_id_fkey"
      columns: ["target_page_id","world_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "anchors_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"assets": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"duration_s": number | null,"height": number | null,"id": string,"kind": Database["public"]['Enums']["asset_kind"],"mime": string,"size_bytes": number,"storage_path": string,"thumb_path": string | null,"uploaded_by": string | null,"width": number | null,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"duration_s"?: number | null,"height"?: number | null,"id"?: string,"kind"?: Database["public"]['Enums']["asset_kind"],"mime": string,"size_bytes": number,"storage_path": string,"thumb_path"?: string | null,"uploaded_by"?: string | null,"width"?: number | null,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"duration_s"?: number | null,"height"?: number | null,"id"?: string,"kind"?: Database["public"]['Enums']["asset_kind"],"mime"?: string,"size_bytes"?: number,"storage_path"?: string,"thumb_path"?: string | null,"uploaded_by"?: string | null,"width"?: number | null,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assets_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assets_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "actor_user_id": string | null,"at": string,"batch_id": string | null,"id": number,"new_row": Json | null,"old_row": Json | null,"op": string,"page_id": string | null,"row_id": string | null,"table_name": string,"via": string,"world_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_user_id"?: string | null,"at"?: string,"batch_id"?: string | null,"id"?: never,"new_row"?: Json | null,"old_row"?: Json | null,"op": string,"page_id"?: string | null,"row_id"?: string | null,"table_name": string,"via"?: string,"world_id"?: string | null
                  }
                  Update: {
                    "actor_user_id"?: string | null,"at"?: string,"batch_id"?: string | null,"id"?: never,"new_row"?: Json | null,"old_row"?: Json | null,"op"?: string,"page_id"?: string | null,"row_id"?: string | null,"table_name"?: string,"via"?: string,"world_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_actor_user_id_fkey"
      columns: ["actor_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "audit_log_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "change_batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "audit_log_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"bestiary_pieces": {
                  Row: {
                    "base_key": string | null,"created_at": string,"data": NonNullable<Json>,"deleted_at": string | null,"hidden": boolean,"id": string,"kind": string,"name": string,"origin": string,"position": string,"starred": boolean,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "base_key"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"deleted_at"?: string | null,"hidden"?: boolean,"id"?: string,"kind": string,"name": string,"origin"?: string,"position"?: string,"starred"?: boolean,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "base_key"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"deleted_at"?: string | null,"hidden"?: boolean,"id"?: string,"kind"?: string,"name"?: string,"origin"?: string,"position"?: string,"starred"?: boolean,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bestiary_pieces_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"bestiary_recipes": {
                  Row: {
                    "created_at": string,"data": NonNullable<Json>,"deleted_at": string | null,"id": string,"kind": string,"name": string,"position": string,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"data": NonNullable<Json>,"deleted_at"?: string | null,"id"?: string,"kind": string,"name"?: string,"position"?: string,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"data"?: NonNullable<Json>,"deleted_at"?: string | null,"id"?: string,"kind"?: string,"name"?: string,"position"?: string,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bestiary_recipes_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"block_search": {
                  Row: {
                    "block_id": string,"tsv": unknown,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "block_id": string,"tsv": unknown,"world_id": string
                  }
                  Update: {
                    "block_id"?: string,"tsv"?: unknown,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "block_search_block_id_fkey"
      columns: ["block_id"]
isOneToOne: true
      referencedRelation: "blocks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "block_search_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"blocks": {
                  Row: {
                    "content": NonNullable<Json>,"created_at": string,"deleted_at": string | null,"eff_owner_user_id": string | null,"eff_visibility": Database["public"]['Enums']["visibility_level"],"eff_visible_to": (string)[],"id": string,"page_id": string,"parent_block_id": string | null,"position": string,"props": NonNullable<Json>,"type": string,"updated_at": string,"updated_by": string | null,"visibility": Database["public"]['Enums']["visibility_level"],"visible_to": (string)[],"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content"?: NonNullable<Json>,"created_at"?: string,"deleted_at"?: string | null,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"id"?: string,"page_id": string,"parent_block_id"?: string | null,"position"?: string,"props"?: NonNullable<Json>,"type": string,"updated_at"?: string,"updated_by"?: string | null,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id": string
                  }
                  Update: {
                    "content"?: NonNullable<Json>,"created_at"?: string,"deleted_at"?: string | null,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"id"?: string,"page_id"?: string,"parent_block_id"?: string | null,"position"?: string,"props"?: NonNullable<Json>,"type"?: string,"updated_at"?: string,"updated_by"?: string | null,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "blocks_page_id_world_id_fkey"
      columns: ["page_id","world_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "blocks_parent_block_id_page_id_fkey"
      columns: ["parent_block_id","page_id"]
isOneToOne: false
      referencedRelation: "blocks"
      referencedColumns: ["id","page_id"]
    },{
      foreignKeyName: "blocks_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"board_edges": {
                  Row: {
                    "board_id": string,"both_ways": boolean,"color": string,"created_at": string,"created_by": string | null,"directed": boolean,"eff_owner_user_id": string | null,"eff_visibility": Database["public"]['Enums']["visibility_level"],"eff_visible_to": (string)[],"from_node_id": string,"id": string,"label": string,"to_node_id": string,"type": string | null,"visibility": Database["public"]['Enums']["visibility_level"],"visible_to": (string)[],"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "board_id": string,"both_ways"?: boolean,"color"?: string,"created_at"?: string,"created_by"?: string | null,"directed"?: boolean,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"from_node_id": string,"id"?: string,"label"?: string,"to_node_id": string,"type"?: string | null,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id": string
                  }
                  Update: {
                    "board_id"?: string,"both_ways"?: boolean,"color"?: string,"created_at"?: string,"created_by"?: string | null,"directed"?: boolean,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"from_node_id"?: string,"id"?: string,"label"?: string,"to_node_id"?: string,"type"?: string | null,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "board_edges_board_id_world_id_fkey"
      columns: ["board_id","world_id"]
isOneToOne: false
      referencedRelation: "boards"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "board_edges_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "board_edges_from_node_id_board_id_fkey"
      columns: ["from_node_id","board_id"]
isOneToOne: false
      referencedRelation: "board_nodes"
      referencedColumns: ["id","board_id"]
    },{
      foreignKeyName: "board_edges_to_node_id_board_id_fkey"
      columns: ["to_node_id","board_id"]
isOneToOne: false
      referencedRelation: "board_nodes"
      referencedColumns: ["id","board_id"]
    },{
      foreignKeyName: "board_edges_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"board_nodes": {
                  Row: {
                    "board_id": string,"created_at": string,"created_by": string | null,"eff_owner_user_id": string | null,"eff_visibility": Database["public"]['Enums']["visibility_level"],"eff_visible_to": (string)[],"id": string,"note": string | null,"ref_board_id": string | null,"ref_dungeon_id": string | null,"ref_map_id": string | null,"ref_page_id": string | null,"visibility": Database["public"]['Enums']["visibility_level"] | null,"visible_to": (string)[],"world_id": string,"x": number,"y": number
                  }
                  ComputedFields: never
                  Insert: {
                    "board_id": string,"created_at"?: string,"created_by"?: string | null,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"id"?: string,"note"?: string | null,"ref_board_id"?: string | null,"ref_dungeon_id"?: string | null,"ref_map_id"?: string | null,"ref_page_id"?: string | null,"visibility"?: Database["public"]['Enums']["visibility_level"] | null,"visible_to"?: (string)[],"world_id": string,"x": number,"y": number
                  }
                  Update: {
                    "board_id"?: string,"created_at"?: string,"created_by"?: string | null,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"id"?: string,"note"?: string | null,"ref_board_id"?: string | null,"ref_dungeon_id"?: string | null,"ref_map_id"?: string | null,"ref_page_id"?: string | null,"visibility"?: Database["public"]['Enums']["visibility_level"] | null,"visible_to"?: (string)[],"world_id"?: string,"x"?: number,"y"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "board_nodes_board_id_world_id_fkey"
      columns: ["board_id","world_id"]
isOneToOne: false
      referencedRelation: "boards"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "board_nodes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "board_nodes_ref_board_id_world_id_fkey"
      columns: ["ref_board_id","world_id"]
isOneToOne: false
      referencedRelation: "boards"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "board_nodes_ref_dungeon_id_world_id_fkey"
      columns: ["ref_dungeon_id","world_id"]
isOneToOne: false
      referencedRelation: "dungeons"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "board_nodes_ref_page_id_world_id_fkey"
      columns: ["ref_page_id","world_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "board_nodes_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"boards": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deleted_at": string | null,"eff_owner_user_id": string | null,"eff_visibility": Database["public"]['Enums']["visibility_level"],"eff_visible_to": (string)[],"id": string,"kind": string,"name": string,"owner_participation_id": string | null,"template": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility_level"],"visible_to": (string)[],"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"id"?: string,"kind": string,"name": string,"owner_participation_id"?: string | null,"template"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"id"?: string,"kind"?: string,"name"?: string,"owner_participation_id"?: string | null,"template"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "boards_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "boards_owner_participation_id_world_id_fkey"
      columns: ["owner_participation_id","world_id"]
isOneToOne: false
      referencedRelation: "participations"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "boards_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"calendar_moons": {
                  Row: {
                    "calendar_id": string,"color": string,"cycle_days": number,"id": string,"name": string,"offset_days": number,"position": number,"secret": boolean,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "calendar_id": string,"color": string,"cycle_days": number,"id"?: string,"name": string,"offset_days"?: number,"position": number,"secret"?: boolean,"world_id": string
                  }
                  Update: {
                    "calendar_id"?: string,"color"?: string,"cycle_days"?: number,"id"?: string,"name"?: string,"offset_days"?: number,"position"?: number,"secret"?: boolean,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_moons_calendar_id_world_id_fkey"
      columns: ["calendar_id","world_id"]
isOneToOne: false
      referencedRelation: "calendars"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "calendar_moons_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"calendars": {
                  Row: {
                    "config": NonNullable<Json>,"created_at": string,"epoch_day": number,"id": string,"is_default": boolean,"name": string,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "config": NonNullable<Json>,"created_at"?: string,"epoch_day"?: number,"id"?: string,"is_default"?: boolean,"name": string,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "config"?: NonNullable<Json>,"created_at"?: string,"epoch_day"?: number,"id"?: string,"is_default"?: boolean,"name"?: string,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendars_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"campaign_expansions": {
                  Row: {
                    "campaign_id": string,"enabled_at": string,"expansion_id": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id": string,"enabled_at"?: string,"expansion_id": string,"world_id": string
                  }
                  Update: {
                    "campaign_id"?: string,"enabled_at"?: string,"expansion_id"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaign_expansions_campaign_id_world_id_fkey"
      columns: ["campaign_id","world_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "campaign_expansions_expansion_id_world_id_fkey"
      columns: ["expansion_id","world_id"]
isOneToOne: false
      referencedRelation: "expansions"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "campaign_expansions_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"campaigns": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"description": string | null,"id": string,"name": string,"position": string,"start_day": number | null,"status": Database["public"]['Enums']["campaign_status"],"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"description"?: string | null,"id"?: string,"name": string,"position"?: string,"start_day"?: number | null,"status"?: Database["public"]['Enums']["campaign_status"],"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"description"?: string | null,"id"?: string,"name"?: string,"position"?: string,"start_day"?: number | null,"status"?: Database["public"]['Enums']["campaign_status"],"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaigns_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"change_batches": {
                  Row: {
                    "actor_user_id": string | null,"created_at": string,"id": string,"kind": string,"label": string | null,"page_id": string | null,"playthrough_id": string | null,"reverted_by_batch_id": string | null,"snapshot": Json | null,"template_id": string | null,"via": string,"world_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_user_id"?: string | null,"created_at"?: string,"id"?: string,"kind"?: string,"label"?: string | null,"page_id"?: string | null,"playthrough_id"?: string | null,"reverted_by_batch_id"?: string | null,"snapshot"?: Json | null,"template_id"?: string | null,"via"?: string,"world_id"?: string | null
                  }
                  Update: {
                    "actor_user_id"?: string | null,"created_at"?: string,"id"?: string,"kind"?: string,"label"?: string | null,"page_id"?: string | null,"playthrough_id"?: string | null,"reverted_by_batch_id"?: string | null,"snapshot"?: Json | null,"template_id"?: string | null,"via"?: string,"world_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "change_batches_actor_user_id_fkey"
      columns: ["actor_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "change_batches_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "change_batches_reverted_by_batch_id_fkey"
      columns: ["reverted_by_batch_id"]
isOneToOne: false
      referencedRelation: "change_batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "change_batches_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "templates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "change_batches_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"character_sheets": {
                  Row: {
                    "applied_version": number,"created_at": string,"dismissed_at": string | null,"duration_kind": string | null,"effect_recipe": Json | null,"extra_ability_categories": (string)[],"id": string,"is_public": boolean,"kind": string,"name": string | null,"owner_participation_id": string | null,"page_id": string,"participation_id": string | null,"playthrough_id": string | null,"portrait_asset_id": string | null,"position": string,"rounds_left": number | null,"source_model_id": string | null,"starred": boolean,"template_id": string | null,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "applied_version"?: number,"created_at"?: string,"dismissed_at"?: string | null,"duration_kind"?: string | null,"effect_recipe"?: Json | null,"extra_ability_categories"?: (string)[],"id"?: string,"is_public"?: boolean,"kind"?: string,"name"?: string | null,"owner_participation_id"?: string | null,"page_id": string,"participation_id"?: string | null,"playthrough_id"?: string | null,"portrait_asset_id"?: string | null,"position"?: string,"rounds_left"?: number | null,"source_model_id"?: string | null,"starred"?: boolean,"template_id"?: string | null,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "applied_version"?: number,"created_at"?: string,"dismissed_at"?: string | null,"duration_kind"?: string | null,"effect_recipe"?: Json | null,"extra_ability_categories"?: (string)[],"id"?: string,"is_public"?: boolean,"kind"?: string,"name"?: string | null,"owner_participation_id"?: string | null,"page_id"?: string,"participation_id"?: string | null,"playthrough_id"?: string | null,"portrait_asset_id"?: string | null,"position"?: string,"rounds_left"?: number | null,"source_model_id"?: string | null,"starred"?: boolean,"template_id"?: string | null,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "character_sheets_owner_fkey"
      columns: ["owner_participation_id","world_id"]
isOneToOne: false
      referencedRelation: "participations"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "character_sheets_page_id_fkey"
      columns: ["page_id"]
isOneToOne: true
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "character_sheets_participation_id_world_id_fkey"
      columns: ["participation_id","world_id"]
isOneToOne: false
      referencedRelation: "participations"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "character_sheets_playthrough_fkey"
      columns: ["playthrough_id","world_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "character_sheets_portrait_fkey"
      columns: ["portrait_asset_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "character_sheets_template_id_world_id_fkey"
      columns: ["template_id","world_id"]
isOneToOne: false
      referencedRelation: "sheet_templates"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "character_sheets_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"characters": {
                  Row: {
                    "cover_asset_id": string | null,"created_at": string,"id": string,"name": string,"player_user_id": string | null,"portrait_asset_id": string | null,"status": Database["public"]['Enums']["character_status"],"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cover_asset_id"?: string | null,"created_at"?: string,"id"?: string,"name": string,"player_user_id"?: string | null,"portrait_asset_id"?: string | null,"status"?: Database["public"]['Enums']["character_status"],"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "cover_asset_id"?: string | null,"created_at"?: string,"id"?: string,"name"?: string,"player_user_id"?: string | null,"portrait_asset_id"?: string | null,"status"?: Database["public"]['Enums']["character_status"],"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "characters_player_user_id_fkey"
      columns: ["player_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "characters_portrait_fkey"
      columns: ["portrait_asset_id","world_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "characters_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"collection_views": {
                  Row: {
                    "collection_id": string,"config": NonNullable<Json>,"created_at": string,"id": string,"kind": string,"name": string,"position": string,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "collection_id": string,"config"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"kind"?: string,"name": string,"position"?: string,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "collection_id"?: string,"config"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"kind"?: string,"name"?: string,"position"?: string,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "collection_views_collection_id_world_id_fkey"
      columns: ["collection_id","world_id"]
isOneToOne: false
      referencedRelation: "collections"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "collection_views_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"collections": {
                  Row: {
                    "created_at": string,"default_template_id": string | null,"id": string,"root_page_id": string,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"default_template_id"?: string | null,"id"?: string,"root_page_id": string,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"default_template_id"?: string | null,"id"?: string,"root_page_id"?: string,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "collections_default_template_fkey"
      columns: ["default_template_id","world_id"]
isOneToOne: false
      referencedRelation: "templates"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "collections_root_page_id_world_id_fkey"
      columns: ["root_page_id","world_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "collections_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"dungeon_clocks": {
                  Row: {
                    "created_at": string,"dungeon_id": string,"encounter_die": number,"encounter_every": number,"encounters": string,"last_encounter": string | null,"last_roll": number | null,"light_left": number | null,"playthrough_id": string,"turn": number,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"dungeon_id": string,"encounter_die"?: number,"encounter_every"?: number,"encounters"?: string,"last_encounter"?: string | null,"last_roll"?: number | null,"light_left"?: number | null,"playthrough_id": string,"turn"?: number,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"dungeon_id"?: string,"encounter_die"?: number,"encounter_every"?: number,"encounters"?: string,"last_encounter"?: string | null,"last_roll"?: number | null,"light_left"?: number | null,"playthrough_id"?: string,"turn"?: number,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dungeon_clocks_dungeon_id_world_id_fkey"
      columns: ["dungeon_id","world_id"]
isOneToOne: false
      referencedRelation: "dungeons"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_clocks_playthrough_id_world_id_fkey"
      columns: ["playthrough_id","world_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_clocks_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"dungeon_door_states": {
                  Row: {
                    "created_at": string,"door_id": string,"playthrough_id": string,"state": string,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"door_id": string,"playthrough_id": string,"state": string,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"door_id"?: string,"playthrough_id"?: string,"state"?: string,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dungeon_door_states_door_id_world_id_fkey"
      columns: ["door_id","world_id"]
isOneToOne: false
      referencedRelation: "dungeon_doors"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_door_states_playthrough_id_world_id_fkey"
      columns: ["playthrough_id","world_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_door_states_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"dungeon_doors": {
                  Row: {
                    "created_at": string,"floor_id": string,"id": string,"kind": string,"side": string,"updated_at": string,"world_id": string,"x": number,"y": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"floor_id": string,"id"?: string,"kind"?: string,"side": string,"updated_at"?: string,"world_id": string,"x": number,"y": number
                  }
                  Update: {
                    "created_at"?: string,"floor_id"?: string,"id"?: string,"kind"?: string,"side"?: string,"updated_at"?: string,"world_id"?: string,"x"?: number,"y"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "dungeon_doors_floor_id_world_id_fkey"
      columns: ["floor_id","world_id"]
isOneToOne: false
      referencedRelation: "dungeon_floors"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_doors_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"dungeon_events": {
                  Row: {
                    "created_at": string,"dungeon_id": string | null,"id": number,"playthrough_id": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"dungeon_id"?: string | null,"id"?: never,"playthrough_id": string,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"dungeon_id"?: string | null,"id"?: never,"playthrough_id"?: string,"world_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"dungeon_floors": {
                  Row: {
                    "cols": number,"created_at": string,"dungeon_id": string,"id": string,"name": string,"position": string,"rows": number,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cols": number,"created_at"?: string,"dungeon_id": string,"id"?: string,"name": string,"position"?: string,"rows": number,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "cols"?: number,"created_at"?: string,"dungeon_id"?: string,"id"?: string,"name"?: string,"position"?: string,"rows"?: number,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dungeon_floors_dungeon_id_world_id_fkey"
      columns: ["dungeon_id","world_id"]
isOneToOne: false
      referencedRelation: "dungeons"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_floors_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"dungeon_fog": {
                  Row: {
                    "cells": string,"cols": number,"created_at": string,"dungeon_id": string,"floor_id": string,"playthrough_id": string,"rows": number,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cells": string,"cols": number,"created_at"?: string,"dungeon_id": string,"floor_id": string,"playthrough_id": string,"rows": number,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "cells"?: string,"cols"?: number,"created_at"?: string,"dungeon_id"?: string,"floor_id"?: string,"playthrough_id"?: string,"rows"?: number,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dungeon_fog_floor_id_dungeon_id_fkey"
      columns: ["floor_id","dungeon_id"]
isOneToOne: false
      referencedRelation: "dungeon_floors"
      referencedColumns: ["id","dungeon_id"]
    },{
      foreignKeyName: "dungeon_fog_floor_id_world_id_fkey"
      columns: ["floor_id","world_id"]
isOneToOne: false
      referencedRelation: "dungeon_floors"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_fog_playthrough_id_world_id_fkey"
      columns: ["playthrough_id","world_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_fog_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"dungeon_parties": {
                  Row: {
                    "created_at": string,"dungeon_id": string,"playthrough_id": string,"room_id": string | null,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"dungeon_id": string,"playthrough_id": string,"room_id"?: string | null,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"dungeon_id"?: string,"playthrough_id"?: string,"room_id"?: string | null,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dungeon_parties_dungeon_id_world_id_fkey"
      columns: ["dungeon_id","world_id"]
isOneToOne: false
      referencedRelation: "dungeons"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_parties_playthrough_id_world_id_fkey"
      columns: ["playthrough_id","world_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_parties_room_id_world_id_fkey"
      columns: ["room_id","world_id"]
isOneToOne: false
      referencedRelation: "dungeon_rooms"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_parties_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"dungeon_pin_states": {
                  Row: {
                    "created_at": string,"pin_id": string,"playthrough_id": string,"resolved": boolean,"revealed": boolean | null,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"pin_id": string,"playthrough_id": string,"resolved"?: boolean,"revealed"?: boolean | null,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"pin_id"?: string,"playthrough_id"?: string,"resolved"?: boolean,"revealed"?: boolean | null,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dungeon_pin_states_pin_id_world_id_fkey"
      columns: ["pin_id","world_id"]
isOneToOne: false
      referencedRelation: "dungeon_pins"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_pin_states_playthrough_id_world_id_fkey"
      columns: ["playthrough_id","world_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_pin_states_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"dungeon_pins": {
                  Row: {
                    "beast": Json | null,"check_dice": string,"check_target": number | null,"created_at": string,"damage_dice": string,"dx": number | null,"dy": number | null,"id": string,"kind": string,"label": string,"notes": string,"player_visible": boolean,"quantity": number,"room_id": string,"target_floor_id": string | null,"target_page_id": string | null,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "beast"?: Json | null,"check_dice"?: string,"check_target"?: number | null,"created_at"?: string,"damage_dice"?: string,"dx"?: number | null,"dy"?: number | null,"id"?: string,"kind": string,"label"?: string,"notes"?: string,"player_visible"?: boolean,"quantity"?: number,"room_id": string,"target_floor_id"?: string | null,"target_page_id"?: string | null,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "beast"?: Json | null,"check_dice"?: string,"check_target"?: number | null,"created_at"?: string,"damage_dice"?: string,"dx"?: number | null,"dy"?: number | null,"id"?: string,"kind"?: string,"label"?: string,"notes"?: string,"player_visible"?: boolean,"quantity"?: number,"room_id"?: string,"target_floor_id"?: string | null,"target_page_id"?: string | null,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dungeon_pins_room_id_world_id_fkey"
      columns: ["room_id","world_id"]
isOneToOne: false
      referencedRelation: "dungeon_rooms"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_pins_target_floor_id_world_id_fkey"
      columns: ["target_floor_id","world_id"]
isOneToOne: false
      referencedRelation: "dungeon_floors"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_pins_target_page_id_world_id_fkey"
      columns: ["target_page_id","world_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_pins_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"dungeon_player_marks": {
                  Row: {
                    "digest": string | null,"dungeon_id": string,"playthrough_id": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "digest"?: string | null,"dungeon_id": string,"playthrough_id": string,"world_id": string
                  }
                  Update: {
                    "digest"?: string | null,"dungeon_id"?: string,"playthrough_id"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dungeon_player_marks_dungeon_id_fkey"
      columns: ["dungeon_id"]
isOneToOne: false
      referencedRelation: "dungeons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dungeon_player_marks_playthrough_id_fkey"
      columns: ["playthrough_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dungeon_player_marks_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"dungeon_room_states": {
                  Row: {
                    "created_at": string,"playthrough_id": string,"revealed": boolean,"room_id": string,"updated_at": string,"visited": boolean,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"playthrough_id": string,"revealed"?: boolean,"room_id": string,"updated_at"?: string,"visited"?: boolean,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"playthrough_id"?: string,"revealed"?: boolean,"room_id"?: string,"updated_at"?: string,"visited"?: boolean,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dungeon_room_states_playthrough_id_world_id_fkey"
      columns: ["playthrough_id","world_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_room_states_room_id_world_id_fkey"
      columns: ["room_id","world_id"]
isOneToOne: false
      referencedRelation: "dungeon_rooms"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_room_states_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"dungeon_rooms": {
                  Row: {
                    "created_at": string,"danger": string,"description": string,"floor_id": string,"gm_notes": string,"h": number,"height_text": string,"id": string,"length_text": string,"light": string,"name": string,"read_aloud": string,"room_type": string,"updated_at": string,"w": number,"width_text": string,"world_id": string,"x": number,"y": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"danger"?: string,"description"?: string,"floor_id": string,"gm_notes"?: string,"h": number,"height_text"?: string,"id"?: string,"length_text"?: string,"light"?: string,"name"?: string,"read_aloud"?: string,"room_type"?: string,"updated_at"?: string,"w": number,"width_text"?: string,"world_id": string,"x": number,"y": number
                  }
                  Update: {
                    "created_at"?: string,"danger"?: string,"description"?: string,"floor_id"?: string,"gm_notes"?: string,"h"?: number,"height_text"?: string,"id"?: string,"length_text"?: string,"light"?: string,"name"?: string,"read_aloud"?: string,"room_type"?: string,"updated_at"?: string,"w"?: number,"width_text"?: string,"world_id"?: string,"x"?: number,"y"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "dungeon_rooms_floor_id_world_id_fkey"
      columns: ["floor_id","world_id"]
isOneToOne: false
      referencedRelation: "dungeon_floors"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_rooms_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"dungeon_tokens": {
                  Row: {
                    "col": number,"created_at": string,"dungeon_id": string,"floor_id": string,"id": string,"label": string,"participation_id": string | null,"playthrough_id": string,"row": number,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "col": number,"created_at"?: string,"dungeon_id": string,"floor_id": string,"id"?: string,"label": string,"participation_id"?: string | null,"playthrough_id": string,"row": number,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "col"?: number,"created_at"?: string,"dungeon_id"?: string,"floor_id"?: string,"id"?: string,"label"?: string,"participation_id"?: string | null,"playthrough_id"?: string,"row"?: number,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dungeon_tokens_floor_id_dungeon_id_fkey"
      columns: ["floor_id","dungeon_id"]
isOneToOne: false
      referencedRelation: "dungeon_floors"
      referencedColumns: ["id","dungeon_id"]
    },{
      foreignKeyName: "dungeon_tokens_floor_id_world_id_fkey"
      columns: ["floor_id","world_id"]
isOneToOne: false
      referencedRelation: "dungeon_floors"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_tokens_participation_id_world_id_fkey"
      columns: ["participation_id","world_id"]
isOneToOne: false
      referencedRelation: "participations"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_tokens_playthrough_id_world_id_fkey"
      columns: ["playthrough_id","world_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeon_tokens_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"dungeons": {
                  Row: {
                    "created_at": string,"description": string,"id": string,"name": string,"page_id": string | null,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"id"?: string,"name": string,"page_id"?: string | null,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"id"?: string,"name"?: string,"page_id"?: string | null,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dungeons_page_id_world_id_fkey"
      columns: ["page_id","world_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "dungeons_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"effect_lines": {
                  Row: {
                    "ability_id": string | null,"ability_part": string | null,"catalog_ability_id": string | null,"catalog_item_id": string | null,"created_at": string,"field_id": string | null,"id": string,"is_hidden": boolean,"item_id": string | null,"position": string,"step": string,"target": string,"temp_id": string | null,"updated_at": string,"updated_by": string | null,"value": number,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ability_id"?: string | null,"ability_part"?: string | null,"catalog_ability_id"?: string | null,"catalog_item_id"?: string | null,"created_at"?: string,"field_id"?: string | null,"id"?: string,"is_hidden"?: boolean,"item_id"?: string | null,"position"?: string,"step": string,"target": string,"temp_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"value": number,"world_id": string
                  }
                  Update: {
                    "ability_id"?: string | null,"ability_part"?: string | null,"catalog_ability_id"?: string | null,"catalog_item_id"?: string | null,"created_at"?: string,"field_id"?: string | null,"id"?: string,"is_hidden"?: boolean,"item_id"?: string | null,"position"?: string,"step"?: string,"target"?: string,"temp_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"value"?: number,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "effect_lines_ability_fk"
      columns: ["ability_id","world_id"]
isOneToOne: false
      referencedRelation: "sheet_abilities"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "effect_lines_catalog_ability_fk"
      columns: ["catalog_ability_id","world_id"]
isOneToOne: false
      referencedRelation: "world_abilities"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "effect_lines_catalog_item_id_world_id_fkey"
      columns: ["catalog_item_id","world_id"]
isOneToOne: false
      referencedRelation: "world_items"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "effect_lines_field_id_world_id_fkey"
      columns: ["field_id","world_id"]
isOneToOne: false
      referencedRelation: "sheet_fields"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "effect_lines_item_id_world_id_fkey"
      columns: ["item_id","world_id"]
isOneToOne: false
      referencedRelation: "sheet_items"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "effect_lines_temp_id_world_id_fkey"
      columns: ["temp_id","world_id"]
isOneToOne: false
      referencedRelation: "sheet_temp_effects"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "effect_lines_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"expansions": {
                  Row: {
                    "created_at": string,"description": string | null,"icon": string | null,"id": string,"name": string,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"icon"?: string | null,"id"?: string,"name": string,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"icon"?: string | null,"id"?: string,"name"?: string,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expansions_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"game_sessions": {
                  Row: {
                    "auto_created": boolean,"created_by": string | null,"ended_at": string | null,"id": string,"last_activity_at": string,"number": number,"playthrough_id": string,"started_at": string,"summary_page_id": string | null,"title": string | null,"world_day": number | null,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auto_created"?: boolean,"created_by"?: string | null,"ended_at"?: string | null,"id"?: string,"last_activity_at"?: string,"number": number,"playthrough_id": string,"started_at"?: string,"summary_page_id"?: string | null,"title"?: string | null,"world_day"?: number | null,"world_id": string
                  }
                  Update: {
                    "auto_created"?: boolean,"created_by"?: string | null,"ended_at"?: string | null,"id"?: string,"last_activity_at"?: string,"number"?: number,"playthrough_id"?: string,"started_at"?: string,"summary_page_id"?: string | null,"title"?: string | null,"world_day"?: number | null,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "game_sessions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "game_sessions_playthrough_id_world_id_fkey"
      columns: ["playthrough_id","world_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "game_sessions_summary_page_id_fkey"
      columns: ["summary_page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "game_sessions_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"graph_positions": {
                  Row: {
                    "campaign_id": string | null,"page_id": string,"pinned": boolean,"updated_at": string,"world_id": string,"x": number,"y": number
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id"?: string | null,"page_id": string,"pinned"?: boolean,"updated_at"?: string,"world_id": string,"x": number,"y": number
                  }
                  Update: {
                    "campaign_id"?: string | null,"page_id"?: string,"pinned"?: boolean,"updated_at"?: string,"world_id"?: string,"x"?: number,"y"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "graph_positions_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "graph_positions_page_id_world_id_fkey"
      columns: ["page_id","world_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "graph_positions_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"image_edits": {
                  Row: {
                    "annotations": NonNullable<Json>,"asset_id": string,"created_at": string,"created_by": string | null,"filters": NonNullable<Json>,"height": number,"source_asset_id": string,"width": number,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "annotations"?: NonNullable<Json>,"asset_id": string,"created_at"?: string,"created_by"?: string | null,"filters"?: NonNullable<Json>,"height": number,"source_asset_id": string,"width": number,"world_id": string
                  }
                  Update: {
                    "annotations"?: NonNullable<Json>,"asset_id"?: string,"created_at"?: string,"created_by"?: string | null,"filters"?: NonNullable<Json>,"height"?: number,"source_asset_id"?: string,"width"?: number,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "image_edits_asset_id_world_id_fkey"
      columns: ["asset_id","world_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "image_edits_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "image_edits_source_asset_id_world_id_fkey"
      columns: ["source_asset_id","world_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "image_edits_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"infobox_images": {
                  Row: {
                    "asset_id": string | null,"caption": string | null,"created_at": string,"eff_owner_user_id": string | null,"eff_visibility": Database["public"]['Enums']["visibility_level"],"eff_visible_to": (string)[],"id": string,"label": string,"page_id": string,"position": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility_level"],"visible_to": (string)[],"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id"?: string | null,"caption"?: string | null,"created_at"?: string,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"id"?: string,"label": string,"page_id": string,"position"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id": string
                  }
                  Update: {
                    "asset_id"?: string | null,"caption"?: string | null,"created_at"?: string,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"id"?: string,"label"?: string,"page_id"?: string,"position"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "infobox_images_asset_id_world_id_fkey"
      columns: ["asset_id","world_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "infobox_images_page_id_world_id_fkey"
      columns: ["page_id","world_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "infobox_images_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"journal_sends": {
                  Row: {
                    "asked_page_id": string | null,"clash": boolean,"id": string,"page_id": string | null,"received_at": string,"user_id": string,"world_id": string

                  }
                  Insert: {
                    "asked_page_id"?: string | null,"clash"?: boolean,"id": string,"page_id"?: string | null,"received_at"?: string,"user_id": string,"world_id": string
                  }
                  Update: {
                    "asked_page_id"?: string | null,"clash"?: boolean,"id"?: string,"page_id"?: string | null,"received_at"?: string,"user_id"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "journal_sends_user_id_fkey"
      columns: ["user_id"]
      isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "journal_sends_world_id_fkey"
      columns: ["world_id"]
      isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"knowledge_requests": {
                  Row: {
                    "created_at": string,"evidence_page_ids": (string)[],"gm_message": string | null,"id": string,"message": string,"page_id": string,"participation_id": string,"requester_user_id": string,"resolved_at": string | null,"resolved_by": string | null,"revealed": Json | null,"source_block_id": string | null,"source_event_id": string | null,"source_quest_id": string | null,"status": Database["public"]['Enums']["request_status"],"target_block_id": string | null,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"evidence_page_ids"?: (string)[],"gm_message"?: string | null,"id"?: string,"message": string,"page_id": string,"participation_id": string,"requester_user_id": string,"resolved_at"?: string | null,"resolved_by"?: string | null,"revealed"?: Json | null,"source_block_id"?: string | null,"source_event_id"?: string | null,"source_quest_id"?: string | null,"status"?: Database["public"]['Enums']["request_status"],"target_block_id"?: string | null,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"evidence_page_ids"?: (string)[],"gm_message"?: string | null,"id"?: string,"message"?: string,"page_id"?: string,"participation_id"?: string,"requester_user_id"?: string,"resolved_at"?: string | null,"resolved_by"?: string | null,"revealed"?: Json | null,"source_block_id"?: string | null,"source_event_id"?: string | null,"source_quest_id"?: string | null,"status"?: Database["public"]['Enums']["request_status"],"target_block_id"?: string | null,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "knowledge_requests_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "knowledge_requests_participation_id_fkey"
      columns: ["participation_id"]
isOneToOne: false
      referencedRelation: "participations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "knowledge_requests_source_block_id_fkey"
      columns: ["source_block_id"]
isOneToOne: false
      referencedRelation: "blocks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "knowledge_requests_source_event_id_fkey"
      columns: ["source_event_id"]
isOneToOne: false
      referencedRelation: "timeline_events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "knowledge_requests_source_quest_id_fkey"
      columns: ["source_quest_id"]
isOneToOne: false
      referencedRelation: "quests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "knowledge_requests_target_block_id_fkey"
      columns: ["target_block_id"]
isOneToOne: false
      referencedRelation: "blocks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "knowledge_requests_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"links": {
                  Row: {
                    "color": string | null,"created_at": string,"created_by": string | null,"directed": boolean | null,"eff_owner_user_id": string | null,"eff_visibility": Database["public"]['Enums']["visibility_level"],"eff_visible_to": (string)[],"id": number,"kind": string,"label": string | null,"source_block_id": string | null,"source_page_id": string,"source_property_value_id": string | null,"target_page_id": string,"visibility": Database["public"]['Enums']["visibility_level"],"visible_to": (string)[],"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string | null,"created_at"?: string,"created_by"?: string | null,"directed"?: boolean | null,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"id"?: never,"kind"?: string,"label"?: string | null,"source_block_id"?: string | null,"source_page_id": string,"source_property_value_id"?: string | null,"target_page_id": string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id": string
                  }
                  Update: {
                    "color"?: string | null,"created_at"?: string,"created_by"?: string | null,"directed"?: boolean | null,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"id"?: never,"kind"?: string,"label"?: string | null,"source_block_id"?: string | null,"source_page_id"?: string,"source_property_value_id"?: string | null,"target_page_id"?: string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "links_source_block_id_fkey"
      columns: ["source_block_id"]
isOneToOne: false
      referencedRelation: "blocks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "links_source_page_id_fkey"
      columns: ["source_page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "links_source_property_value_id_fkey"
      columns: ["source_property_value_id"]
isOneToOne: false
      referencedRelation: "page_property_values"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "links_target_page_id_fkey"
      columns: ["target_page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "links_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"live_combat_inputs": {
                  Row: {
                    "created_at": string,"id": string,"kind": string,"participation_id": string,"payload": NonNullable<Json>,"playthrough_id": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"kind": string,"participation_id": string,"payload"?: NonNullable<Json>,"playthrough_id": string,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: string,"participation_id"?: string,"payload"?: NonNullable<Json>,"playthrough_id"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "live_combat_inputs_participation_id_fkey"
      columns: ["participation_id"]
isOneToOne: false
      referencedRelation: "participations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "live_combat_inputs_playthrough_id_fkey"
      columns: ["playthrough_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "live_combat_inputs_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"live_combat_undos": {
                  Row: {
                    "combat_id": string,"id": number,"label": string,"state": NonNullable<Json>,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "combat_id": string,"id"?: never,"label": string,"state": NonNullable<Json>,"world_id": string
                  }
                  Update: {
                    "combat_id"?: string,"id"?: never,"label"?: string,"state"?: NonNullable<Json>,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "live_combat_undos_combat_id_fkey"
      columns: ["combat_id"]
isOneToOne: false
      referencedRelation: "live_combats"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "live_combat_undos_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"live_combat_views": {
                  Row: {
                    "participation_id": string,"playthrough_id": string,"view": NonNullable<Json>,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "participation_id": string,"playthrough_id": string,"view": NonNullable<Json>,"world_id": string
                  }
                  Update: {
                    "participation_id"?: string,"playthrough_id"?: string,"view"?: NonNullable<Json>,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "live_combat_views_participation_id_fkey"
      columns: ["participation_id"]
isOneToOne: true
      referencedRelation: "participations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "live_combat_views_playthrough_id_fkey"
      columns: ["playthrough_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "live_combat_views_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"live_combats": {
                  Row: {
                    "created_at": string,"id": string,"playthrough_id": string,"state": NonNullable<Json>,"status": string,"updated_at": string,"version": number,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"playthrough_id": string,"state": NonNullable<Json>,"status"?: string,"updated_at"?: string,"version"?: number,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"playthrough_id"?: string,"state"?: NonNullable<Json>,"status"?: string,"updated_at"?: string,"version"?: number,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "live_combats_playthrough_id_fkey"
      columns: ["playthrough_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "live_combats_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"map_fog": {
                  Row: {
                    "cell": number,"cols": number,"map_id": string,"mask": string,"playthrough_id": string,"rows": number,"updated_at": string,"updated_by": string | null,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cell": number,"cols": number,"map_id": string,"mask": string,"playthrough_id": string,"rows": number,"updated_at"?: string,"updated_by"?: string | null,"world_id": string
                  }
                  Update: {
                    "cell"?: number,"cols"?: number,"map_id"?: string,"mask"?: string,"playthrough_id"?: string,"rows"?: number,"updated_at"?: string,"updated_by"?: string | null,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "map_fog_map_id_world_id_fkey"
      columns: ["map_id","world_id"]
isOneToOne: false
      referencedRelation: "maps"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "map_fog_playthrough_id_world_id_fkey"
      columns: ["playthrough_id","world_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "map_fog_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "map_fog_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"map_fog_events": {
                  Row: {
                    "created_at": string,"id": number,"map_id": string,"playthrough_id": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"map_id": string,"playthrough_id": string,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"map_id"?: string,"playthrough_id"?: string,"world_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"map_layers": {
                  Row: {
                    "asset_id": string,"created_at": string,"eff_owner_user_id": string | null,"eff_visibility": Database["public"]['Enums']["visibility_level"],"eff_visible_to": (string)[],"id": string,"kind": string,"map_id": string,"name": string,"opacity": number,"position": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility_level"],"visible_to": (string)[],"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id": string,"created_at"?: string,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"id"?: string,"kind"?: string,"map_id": string,"name": string,"opacity"?: number,"position"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id": string
                  }
                  Update: {
                    "asset_id"?: string,"created_at"?: string,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"id"?: string,"kind"?: string,"map_id"?: string,"name"?: string,"opacity"?: number,"position"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "map_layers_asset_id_world_id_fkey"
      columns: ["asset_id","world_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "map_layers_map_id_world_id_fkey"
      columns: ["map_id","world_id"]
isOneToOne: false
      referencedRelation: "maps"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "map_layers_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"map_pins": {
                  Row: {
                    "color": string,"created_at": string,"eff_owner_user_id": string | null,"eff_visibility": Database["public"]['Enums']["visibility_level"],"eff_visible_to": (string)[],"icon": string,"id": string,"label": string,"layer_id": string | null,"map_id": string,"target_map_id": string | null,"target_page_id": string | null,"updated_at": string,"visibility": Database["public"]['Enums']["visibility_level"],"visible_to": (string)[],"world_id": string,"x": number,"y": number
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"created_at"?: string,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"icon"?: string,"id"?: string,"label"?: string,"layer_id"?: string | null,"map_id": string,"target_map_id"?: string | null,"target_page_id"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id": string,"x": number,"y": number
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"icon"?: string,"id"?: string,"label"?: string,"layer_id"?: string | null,"map_id"?: string,"target_map_id"?: string | null,"target_page_id"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id"?: string,"x"?: number,"y"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "map_pins_layer_id_map_id_fkey"
      columns: ["layer_id","map_id"]
isOneToOne: false
      referencedRelation: "map_layers"
      referencedColumns: ["id","map_id"]
    },{
      foreignKeyName: "map_pins_map_id_world_id_fkey"
      columns: ["map_id","world_id"]
isOneToOne: false
      referencedRelation: "maps"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "map_pins_target_map_id_world_id_fkey"
      columns: ["target_map_id","world_id"]
isOneToOne: false
      referencedRelation: "maps"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "map_pins_target_page_id_world_id_fkey"
      columns: ["target_page_id","world_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "map_pins_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"maps": {
                  Row: {
                    "base_asset_id": string,"created_at": string,"eff_owner_user_id": string | null,"eff_visibility": Database["public"]['Enums']["visibility_level"],"eff_visible_to": (string)[],"expansion_id": string | null,"height": number,"id": string,"name": string,"page_id": string | null,"updated_at": string,"visibility": Database["public"]['Enums']["visibility_level"],"visible_to": (string)[],"width": number,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "base_asset_id": string,"created_at"?: string,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"expansion_id"?: string | null,"height": number,"id"?: string,"name": string,"page_id"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"width": number,"world_id": string
                  }
                  Update: {
                    "base_asset_id"?: string,"created_at"?: string,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"expansion_id"?: string | null,"height"?: number,"id"?: string,"name"?: string,"page_id"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"width"?: number,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "maps_base_asset_id_world_id_fkey"
      columns: ["base_asset_id","world_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "maps_expansion_id_world_id_fkey"
      columns: ["expansion_id","world_id"]
isOneToOne: false
      referencedRelation: "expansions"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "maps_page_id_world_id_fkey"
      columns: ["page_id","world_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "maps_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"mention_aliases": {
                  Row: {
                    "alias": string,"block_id": string,"occurrence": number,"target": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alias": string,"block_id": string,"occurrence": number,"target": string
                  }
                  Update: {
                    "alias"?: string,"block_id"?: string,"occurrence"?: number,"target"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "mention_aliases_block_id_fkey"
      columns: ["block_id"]
isOneToOne: false
      referencedRelation: "blocks"
      referencedColumns: ["id"]
    }
                  ]
                },"mention_ref_key": {
                  Row: {
                    "id": boolean,"key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: boolean,"key": string
                  }
                  Update: {
                    "id"?: boolean,"key"?: string
                  }
                  Relationships: [
                    
                  ]
                },"notifications": {
                  Row: {
                    "created_at": string,"creator_id": string | null,"id": string,"kind": string,"note_id": string | null,"page_id": string | null,"proposal_id": string | null,"read_at": string | null,"request_id": string | null,"user_id": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"creator_id"?: string | null,"id"?: string,"kind": string,"note_id"?: string | null,"page_id"?: string | null,"proposal_id"?: string | null,"read_at"?: string | null,"request_id"?: string | null,"user_id": string,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"creator_id"?: string | null,"id"?: string,"kind"?: string,"note_id"?: string | null,"page_id"?: string | null,"proposal_id"?: string | null,"read_at"?: string | null,"request_id"?: string | null,"user_id"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_creator_id_fkey"
      columns: ["creator_id"]
isOneToOne: false
      referencedRelation: "world_creators"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_note_id_fkey"
      columns: ["note_id"]
isOneToOne: false
      referencedRelation: "page_player_notes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_proposal_id_fkey"
      columns: ["proposal_id"]
isOneToOne: false
      referencedRelation: "proposals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "knowledge_requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"notion_imports": {
                  Row: {
                    "assets": (string)[],"block_ids": (string)[],"blocks": number,"created_at": string,"id": string,"move_id": string,"pages": (string)[],"seq": number,"undone_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assets"?: (string)[],"block_ids"?: (string)[],"blocks": number,"created_at"?: string,"id": string,"move_id": string,"pages": (string)[],"seq": number,"undone_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "assets"?: (string)[],"block_ids"?: (string)[],"blocks"?: number,"created_at"?: string,"id"?: string,"move_id"?: string,"pages"?: (string)[],"seq"?: number,"undone_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notion_imports_move_id_fkey"
      columns: ["move_id"]
isOneToOne: false
      referencedRelation: "notion_moves"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notion_imports_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notion_moves": {
                  Row: {
                    "created_at": string,"destination": string,"id": string,"participation_id": string,"planned": (string)[],"title": string,"user_id": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"destination"?: string,"id": string,"participation_id": string,"planned": (string)[],"title": string,"user_id": string,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"destination"?: string,"id"?: string,"participation_id"?: string,"planned"?: (string)[],"title"?: string,"user_id"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notion_moves_participation_id_fkey"
      columns: ["participation_id"]
isOneToOne: false
      referencedRelation: "participations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notion_moves_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notion_moves_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"page_layers": {
                  Row: {
                    "body": string,"campaign_id": string | null,"created_at": string,"created_by": string | null,"eff_visibility": Database["public"]['Enums']["visibility_level"],"eff_visible_to": (string)[],"id": string,"page_id": string,"playthrough_id": string | null,"updated_at": string,"visibility": Database["public"]['Enums']["visibility_level"],"visible_to": (string)[],"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"campaign_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"id"?: string,"page_id": string,"playthrough_id"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id": string
                  }
                  Update: {
                    "body"?: string,"campaign_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"id"?: string,"page_id"?: string,"playthrough_id"?: string | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "page_layers_campaign_id_world_id_fkey"
      columns: ["campaign_id","world_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "page_layers_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "page_layers_page_id_world_id_fkey"
      columns: ["page_id","world_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "page_layers_playthrough_id_world_id_fkey"
      columns: ["playthrough_id","world_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "page_layers_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"page_player_notes": {
                  Row: {
                    "author_user_id": string,"body": string,"created_at": string,"id": string,"page_id": string,"participation_id": string,"playthrough_id": string,"shared_with": (string)[],"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_user_id"?: string,"body": string,"created_at"?: string,"id"?: string,"page_id": string,"participation_id": string,"playthrough_id": string,"shared_with"?: (string)[],"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "author_user_id"?: string,"body"?: string,"created_at"?: string,"id"?: string,"page_id"?: string,"participation_id"?: string,"playthrough_id"?: string,"shared_with"?: (string)[],"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "page_player_notes_author_user_id_fkey"
      columns: ["author_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "page_player_notes_page_id_world_id_fkey"
      columns: ["page_id","world_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "page_player_notes_participation_id_world_id_fkey"
      columns: ["participation_id","world_id"]
isOneToOne: false
      referencedRelation: "participations"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "page_player_notes_playthrough_id_world_id_fkey"
      columns: ["playthrough_id","world_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "page_player_notes_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"page_property_values": {
                  Row: {
                    "eff_owner_user_id": string | null,"eff_visibility": Database["public"]['Enums']["visibility_level"],"eff_visible_to": (string)[],"id": string,"page_id": string,"property_id": string,"updated_at": string,"value": NonNullable<Json>,"visibility": Database["public"]['Enums']["visibility_level"],"visible_to": (string)[],"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"id"?: string,"page_id": string,"property_id": string,"updated_at"?: string,"value"?: NonNullable<Json>,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id": string
                  }
                  Update: {
                    "eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"id"?: string,"page_id"?: string,"property_id"?: string,"updated_at"?: string,"value"?: NonNullable<Json>,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "page_property_values_page_id_world_id_fkey"
      columns: ["page_id","world_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "page_property_values_property_fkey"
      columns: ["property_id"]
isOneToOne: false
      referencedRelation: "property_definitions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "page_property_values_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"pages": {
                  Row: {
                    "aliases": (string)[],"campaign_id": string | null,"collection_id": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"draft_template_id": string | null,"eff_visibility": Database["public"]['Enums']["visibility_level"],"eff_visible_to": (string)[],"expansion_id": string | null,"icon": string | null,"id": string,"journal_participation_id": string | null,"kind": Database["public"]['Enums']["page_kind"],"owner_user_id": string | null,"parent_id": string | null,"playthrough_id": string | null,"position": string,"session_id": string | null,"template_id": string | null,"title": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility_level"],"visible_to": (string)[],"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aliases"?: (string)[],"campaign_id"?: string | null,"collection_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"draft_template_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"expansion_id"?: string | null,"icon"?: string | null,"id"?: string,"journal_participation_id"?: string | null,"kind"?: Database["public"]['Enums']["page_kind"],"owner_user_id"?: string | null,"parent_id"?: string | null,"playthrough_id"?: string | null,"position"?: string,"session_id"?: string | null,"template_id"?: string | null,"title": string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id": string
                  }
                  Update: {
                    "aliases"?: (string)[],"campaign_id"?: string | null,"collection_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"draft_template_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"expansion_id"?: string | null,"icon"?: string | null,"id"?: string,"journal_participation_id"?: string | null,"kind"?: Database["public"]['Enums']["page_kind"],"owner_user_id"?: string | null,"parent_id"?: string | null,"playthrough_id"?: string | null,"position"?: string,"session_id"?: string | null,"template_id"?: string | null,"title"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pages_campaign_id_world_id_fkey"
      columns: ["campaign_id","world_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "pages_collection_fkey"
      columns: ["collection_id","world_id"]
isOneToOne: false
      referencedRelation: "collections"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "pages_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pages_draft_template_id_fkey"
      columns: ["draft_template_id"]
isOneToOne: false
      referencedRelation: "templates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pages_expansion_fkey"
      columns: ["expansion_id","world_id"]
isOneToOne: false
      referencedRelation: "expansions"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "pages_journal_participation_id_fkey"
      columns: ["journal_participation_id"]
isOneToOne: false
      referencedRelation: "participations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pages_owner_user_id_fkey"
      columns: ["owner_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pages_parent_id_world_id_fkey"
      columns: ["parent_id","world_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "pages_playthrough_id_world_id_fkey"
      columns: ["playthrough_id","world_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "pages_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "game_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pages_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "templates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pages_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"participations": {
                  Row: {
                    "character_id": string,"id": string,"joined_at": string,"journal_page_id": string | null,"playthrough_id": string,"sheet_page_id": string | null,"status": Database["public"]['Enums']["participation_status"],"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "character_id": string,"id"?: string,"joined_at"?: string,"journal_page_id"?: string | null,"playthrough_id": string,"sheet_page_id"?: string | null,"status"?: Database["public"]['Enums']["participation_status"],"world_id": string
                  }
                  Update: {
                    "character_id"?: string,"id"?: string,"joined_at"?: string,"journal_page_id"?: string | null,"playthrough_id"?: string,"sheet_page_id"?: string | null,"status"?: Database["public"]['Enums']["participation_status"],"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "participations_character_id_world_id_fkey"
      columns: ["character_id","world_id"]
isOneToOne: false
      referencedRelation: "characters"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "participations_journal_page_id_fkey"
      columns: ["journal_page_id"]
isOneToOne: true
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "participations_playthrough_id_world_id_fkey"
      columns: ["playthrough_id","world_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "participations_sheet_page_id_fkey"
      columns: ["sheet_page_id"]
isOneToOne: true
      referencedRelation: "pages"
      referencedColumns: ["id"]
    }
                  ]
                },"playthrough_expansions": {
                  Row: {
                    "activated_at": string,"active": boolean,"deactivated_at": string | null,"expansion_id": string,"playthrough_id": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activated_at"?: string,"active"?: boolean,"deactivated_at"?: string | null,"expansion_id": string,"playthrough_id": string,"world_id": string
                  }
                  Update: {
                    "activated_at"?: string,"active"?: boolean,"deactivated_at"?: string | null,"expansion_id"?: string,"playthrough_id"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "playthrough_expansions_expansion_id_world_id_fkey"
      columns: ["expansion_id","world_id"]
isOneToOne: false
      referencedRelation: "expansions"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "playthrough_expansions_playthrough_id_world_id_fkey"
      columns: ["playthrough_id","world_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "playthrough_expansions_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"playthrough_invites": {
                  Row: {
                    "character_id": string | null,"code": string,"created_at": string,"created_by": string | null,"expires_at": string | null,"id": string,"max_uses": number | null,"playthrough_id": string,"revoked_at": string | null,"uses": number,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "character_id"?: string | null,"code"?: string,"created_at"?: string,"created_by"?: string | null,"expires_at"?: string | null,"id"?: string,"max_uses"?: number | null,"playthrough_id": string,"revoked_at"?: string | null,"uses"?: number,"world_id": string
                  }
                  Update: {
                    "character_id"?: string | null,"code"?: string,"created_at"?: string,"created_by"?: string | null,"expires_at"?: string | null,"id"?: string,"max_uses"?: number | null,"playthrough_id"?: string,"revoked_at"?: string | null,"uses"?: number,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "playthrough_invites_character_id_world_id_fkey"
      columns: ["character_id","world_id"]
isOneToOne: false
      referencedRelation: "characters"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "playthrough_invites_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "playthrough_invites_playthrough_id_world_id_fkey"
      columns: ["playthrough_id","world_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id","world_id"]
    }
                  ]
                },"playthrough_quests": {
                  Row: {
                    "playthrough_id": string,"quest_id": string,"status": string,"timeline_event_id": string | null,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "playthrough_id": string,"quest_id": string,"status"?: string,"timeline_event_id"?: string | null,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "playthrough_id"?: string,"quest_id"?: string,"status"?: string,"timeline_event_id"?: string | null,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "playthrough_quests_playthrough_id_world_id_fkey"
      columns: ["playthrough_id","world_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "playthrough_quests_quest_id_world_id_fkey"
      columns: ["quest_id","world_id"]
isOneToOne: false
      referencedRelation: "quests"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "playthrough_quests_timeline_event_id_fkey"
      columns: ["timeline_event_id"]
isOneToOne: false
      referencedRelation: "timeline_events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "playthrough_quests_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"playthrough_session_templates": {
                  Row: {
                    "playthrough_id": string,"template_id": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "playthrough_id": string,"template_id": string,"world_id": string
                  }
                  Update: {
                    "playthrough_id"?: string,"template_id"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "playthrough_session_templates_playthrough_id_world_id_fkey"
      columns: ["playthrough_id","world_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "playthrough_session_templates_template_id_world_id_fkey"
      columns: ["template_id","world_id"]
isOneToOne: false
      referencedRelation: "templates"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "playthrough_session_templates_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"playthroughs": {
                  Row: {
                    "campaign_id": string,"created_at": string,"current_day": number | null,"deleted_at": string | null,"id": string,"name": string,"sessions_folder_id": string | null,"sheets_folder_id": string | null,"status": Database["public"]['Enums']["playthrough_status"],"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id": string,"created_at"?: string,"current_day"?: number | null,"deleted_at"?: string | null,"id"?: string,"name": string,"sessions_folder_id"?: string | null,"sheets_folder_id"?: string | null,"status"?: Database["public"]['Enums']["playthrough_status"],"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "campaign_id"?: string,"created_at"?: string,"current_day"?: number | null,"deleted_at"?: string | null,"id"?: string,"name"?: string,"sessions_folder_id"?: string | null,"sheets_folder_id"?: string | null,"status"?: Database["public"]['Enums']["playthrough_status"],"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "playthroughs_campaign_id_world_id_fkey"
      columns: ["campaign_id","world_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "playthroughs_sessions_folder_id_fkey"
      columns: ["sessions_folder_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "playthroughs_sheets_folder_id_fkey"
      columns: ["sheets_folder_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"avatar_url": string | null,"created_at": string,"display_name": string,"id": string,"personal_theme": string | null,"updated_at": string,"use_world_themes": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"avatar_url"?: string | null,"created_at"?: string,"display_name": string,"id": string,"personal_theme"?: string | null,"updated_at"?: string,"use_world_themes"?: boolean
                  }
                  Update: {
                    "avatar_path"?: string | null,"avatar_url"?: string | null,"created_at"?: string,"display_name"?: string,"id"?: string,"personal_theme"?: string | null,"updated_at"?: string,"use_world_themes"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"property_definitions": {
                  Row: {
                    "collection_id": string | null,"config": NonNullable<Json>,"created_at": string,"eff_owner_user_id": string | null,"eff_visibility": Database["public"]['Enums']["visibility_level"],"eff_visible_to": (string)[],"expansion_id": string | null,"id": string,"key": string,"label": string,"page_id": string | null,"position": string,"section": string | null,"type": Database["public"]['Enums']["property_type"],"updated_at": string,"visibility": Database["public"]['Enums']["visibility_level"],"visible_to": (string)[],"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "collection_id"?: string | null,"config"?: NonNullable<Json>,"created_at"?: string,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"expansion_id"?: string | null,"id"?: string,"key": string,"label": string,"page_id"?: string | null,"position"?: string,"section"?: string | null,"type": Database["public"]['Enums']["property_type"],"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id": string
                  }
                  Update: {
                    "collection_id"?: string | null,"config"?: NonNullable<Json>,"created_at"?: string,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"expansion_id"?: string | null,"id"?: string,"key"?: string,"label"?: string,"page_id"?: string | null,"position"?: string,"section"?: string | null,"type"?: Database["public"]['Enums']["property_type"],"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "property_definitions_collection_fkey"
      columns: ["collection_id","world_id"]
isOneToOne: false
      referencedRelation: "collections"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "property_definitions_expansion_fkey"
      columns: ["expansion_id","world_id"]
isOneToOne: false
      referencedRelation: "expansions"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "property_definitions_page_id_world_id_fkey"
      columns: ["page_id","world_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "property_definitions_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"proposals": {
                  Row: {
                    "agent_connection_id": string | null,"applied_batch_id": string | null,"author_user_id": string,"connection_name": string,"created_at": string,"gm_verified_at": string | null,"gm_verified_by": string | null,"id": string,"ops": NonNullable<Json>,"page_id": string | null,"participation_id": string | null,"reviewed_at": string | null,"seen": NonNullable<Json>,"sheet_id": string | null,"status": Database["public"]['Enums']["request_status"],"summary": string,"target": string,"world_id": string,"proposal_reachable": boolean | null
                  }
                  ComputedFields: "proposal_reachable"
                  Insert: {
                    "agent_connection_id"?: string | null,"applied_batch_id"?: string | null,"author_user_id": string,"connection_name": string,"created_at"?: string,"gm_verified_at"?: string | null,"gm_verified_by"?: string | null,"id"?: string,"ops": NonNullable<Json>,"page_id"?: string | null,"participation_id"?: string | null,"reviewed_at"?: string | null,"seen"?: NonNullable<Json>,"sheet_id"?: string | null,"status"?: Database["public"]['Enums']["request_status"],"summary": string,"target": string,"world_id": string
                  }
                  Update: {
                    "agent_connection_id"?: string | null,"applied_batch_id"?: string | null,"author_user_id"?: string,"connection_name"?: string,"created_at"?: string,"gm_verified_at"?: string | null,"gm_verified_by"?: string | null,"id"?: string,"ops"?: NonNullable<Json>,"page_id"?: string | null,"participation_id"?: string | null,"reviewed_at"?: string | null,"seen"?: NonNullable<Json>,"sheet_id"?: string | null,"status"?: Database["public"]['Enums']["request_status"],"summary"?: string,"target"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "proposals_agent_connection_id_fkey"
      columns: ["agent_connection_id"]
isOneToOne: false
      referencedRelation: "agent_connections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "proposals_applied_batch_id_fkey"
      columns: ["applied_batch_id"]
isOneToOne: false
      referencedRelation: "change_batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "proposals_author_user_id_fkey"
      columns: ["author_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "proposals_gm_verified_by_fkey"
      columns: ["gm_verified_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "proposals_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "proposals_participation_id_fkey"
      columns: ["participation_id"]
isOneToOne: false
      referencedRelation: "participations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "proposals_sheet_id_fkey"
      columns: ["sheet_id"]
isOneToOne: false
      referencedRelation: "character_sheets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "proposals_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"quest_links": {
                  Row: {
                    "from_quest_id": string,"id": string,"kind": string,"to_quest_id": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "from_quest_id": string,"id"?: string,"kind": string,"to_quest_id": string,"world_id": string
                  }
                  Update: {
                    "from_quest_id"?: string,"id"?: string,"kind"?: string,"to_quest_id"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quest_links_from_quest_id_world_id_fkey"
      columns: ["from_quest_id","world_id"]
isOneToOne: false
      referencedRelation: "quests"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "quest_links_to_quest_id_world_id_fkey"
      columns: ["to_quest_id","world_id"]
isOneToOne: false
      referencedRelation: "quests"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "quest_links_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"quests": {
                  Row: {
                    "campaign_id": string,"created_at": string,"expansion_id": string | null,"id": string,"page_id": string | null,"position": string,"requirements": string,"rewards": string,"suggested_end_day": number | null,"suggested_start_day": number | null,"title": string,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id": string,"created_at"?: string,"expansion_id"?: string | null,"id"?: string,"page_id"?: string | null,"position"?: string,"requirements"?: string,"rewards"?: string,"suggested_end_day"?: number | null,"suggested_start_day"?: number | null,"title": string,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "campaign_id"?: string,"created_at"?: string,"expansion_id"?: string | null,"id"?: string,"page_id"?: string | null,"position"?: string,"requirements"?: string,"rewards"?: string,"suggested_end_day"?: number | null,"suggested_start_day"?: number | null,"title"?: string,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quests_campaign_id_world_id_fkey"
      columns: ["campaign_id","world_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "quests_expansion_id_world_id_fkey"
      columns: ["expansion_id","world_id"]
isOneToOne: false
      referencedRelation: "expansions"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "quests_page_id_world_id_fkey"
      columns: ["page_id","world_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "quests_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"roll_events": {
                  Row: {
                    "created_at": string,"id": number,"playthrough_id": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"playthrough_id": string,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"playthrough_id"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "roll_events_playthrough_id_fkey"
      columns: ["playthrough_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "roll_events_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"roll_log": {
                  Row: {
                    "created_at": string,"dice": Json | null,"expression": string | null,"id": string,"kind": string,"message": string | null,"modifiers": NonNullable<Json>,"offline_id": string | null,"original_formula": string | null,"participation_id": string | null,"playthrough_id": string,"session_id": string | null,"source_label": string | null,"source_page_id": string | null,"undone_at": string | null,"user_id": string | null,"visibility": Database["public"]['Enums']["roll_visibility"],"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"dice"?: Json | null,"expression"?: string | null,"id"?: string,"kind"?: string,"message"?: string | null,"modifiers"?: NonNullable<Json>,"offline_id"?: string | null,"original_formula"?: string | null,"participation_id"?: string | null,"playthrough_id": string,"session_id"?: string | null,"source_label"?: string | null,"source_page_id"?: string | null,"undone_at"?: string | null,"user_id"?: string | null,"visibility"?: Database["public"]['Enums']["roll_visibility"],"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"dice"?: Json | null,"expression"?: string | null,"id"?: string,"kind"?: string,"message"?: string | null,"modifiers"?: NonNullable<Json>,"offline_id"?: string | null,"original_formula"?: string | null,"participation_id"?: string | null,"playthrough_id"?: string,"session_id"?: string | null,"source_label"?: string | null,"source_page_id"?: string | null,"undone_at"?: string | null,"user_id"?: string | null,"visibility"?: Database["public"]['Enums']["roll_visibility"],"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "roll_log_participation_id_fkey"
      columns: ["participation_id"]
isOneToOne: false
      referencedRelation: "participations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "roll_log_playthrough_id_world_id_fkey"
      columns: ["playthrough_id","world_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "roll_log_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "game_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "roll_log_source_page_id_fkey"
      columns: ["source_page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "roll_log_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "roll_log_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"roulette_skills": {
                  Row: {
                    "created_at": string,"data": NonNullable<Json>,"game": string,"id": string,"key": string,"name": string,"rank": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"data"?: NonNullable<Json>,"game": string,"id"?: string,"key": string,"name": string,"rank": string,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"data"?: NonNullable<Json>,"game"?: string,"id"?: string,"key"?: string,"name"?: string,"rank"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "roulette_skills_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"roulette_states": {
                  Row: {
                    "playthrough_id": string,"state": NonNullable<Json>,"version": number,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "playthrough_id": string,"state": NonNullable<Json>,"version"?: number,"world_id": string
                  }
                  Update: {
                    "playthrough_id"?: string,"state"?: NonNullable<Json>,"version"?: number,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "roulette_states_playthrough_id_fkey"
      columns: ["playthrough_id"]
isOneToOne: true
      referencedRelation: "playthroughs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "roulette_states_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"roulette_views": {
                  Row: {
                    "participation_id": string,"playthrough_id": string,"view": NonNullable<Json>,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "participation_id": string,"playthrough_id": string,"view": NonNullable<Json>,"world_id": string
                  }
                  Update: {
                    "participation_id"?: string,"playthrough_id"?: string,"view"?: NonNullable<Json>,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "roulette_views_participation_id_fkey"
      columns: ["participation_id"]
isOneToOne: true
      referencedRelation: "participations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "roulette_views_playthrough_id_fkey"
      columns: ["playthrough_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "roulette_views_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"sheet_abilities": {
                  Row: {
                    "catalog_ability_id": string | null,"category": string | null,"combat": Json | null,"costs": NonNullable<Json>,"created_at": string,"deleted_at": string | null,"description": string,"id": string,"is_active": boolean,"is_hidden": boolean,"level": number | null,"name": string,"nature": string | null,"notify": string,"page_id": string | null,"position": string,"range_text": string | null,"recovery": string,"sheet_id": string,"starred": boolean,"updated_at": string,"updated_by": string | null,"use_kind": string | null,"use_mode": string,"use_name": string | null,"use_rounds": number | null,"uses_current": number | null,"uses_max": number | null,"world_id": string,"sheet_ability_assert_live": undefined | null
                  }
                  ComputedFields: "sheet_ability_assert_live"
                  Insert: {
                    "catalog_ability_id"?: string | null,"category"?: string | null,"combat"?: Json | null,"costs"?: NonNullable<Json>,"created_at"?: string,"deleted_at"?: string | null,"description"?: string,"id"?: string,"is_active"?: boolean,"is_hidden"?: boolean,"level"?: number | null,"name": string,"nature"?: string | null,"notify"?: string,"page_id"?: string | null,"position"?: string,"range_text"?: string | null,"recovery"?: string,"sheet_id": string,"starred"?: boolean,"updated_at"?: string,"updated_by"?: string | null,"use_kind"?: string | null,"use_mode"?: string,"use_name"?: string | null,"use_rounds"?: number | null,"uses_current"?: number | null,"uses_max"?: number | null,"world_id": string
                  }
                  Update: {
                    "catalog_ability_id"?: string | null,"category"?: string | null,"combat"?: Json | null,"costs"?: NonNullable<Json>,"created_at"?: string,"deleted_at"?: string | null,"description"?: string,"id"?: string,"is_active"?: boolean,"is_hidden"?: boolean,"level"?: number | null,"name"?: string,"nature"?: string | null,"notify"?: string,"page_id"?: string | null,"position"?: string,"range_text"?: string | null,"recovery"?: string,"sheet_id"?: string,"starred"?: boolean,"updated_at"?: string,"updated_by"?: string | null,"use_kind"?: string | null,"use_mode"?: string,"use_name"?: string | null,"use_rounds"?: number | null,"uses_current"?: number | null,"uses_max"?: number | null,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sheet_abilities_catalog_fkey"
      columns: ["catalog_ability_id"]
isOneToOne: false
      referencedRelation: "world_abilities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sheet_abilities_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sheet_abilities_sheet_id_world_id_fkey"
      columns: ["sheet_id","world_id"]
isOneToOne: false
      referencedRelation: "character_sheets"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "sheet_abilities_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"sheet_ability_uses": {
                  Row: {
                    "ability_id": string,"created_at": string,"created_by": string | null,"deltas": NonNullable<Json>,"id": string,"log_id": string | null,"sheet_id": string,"undone_at": string | null,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ability_id": string,"created_at"?: string,"created_by"?: string | null,"deltas": NonNullable<Json>,"id"?: string,"log_id"?: string | null,"sheet_id": string,"undone_at"?: string | null,"world_id": string
                  }
                  Update: {
                    "ability_id"?: string,"created_at"?: string,"created_by"?: string | null,"deltas"?: NonNullable<Json>,"id"?: string,"log_id"?: string | null,"sheet_id"?: string,"undone_at"?: string | null,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sheet_ability_uses_ability_id_world_id_fkey"
      columns: ["ability_id","world_id"]
isOneToOne: false
      referencedRelation: "sheet_abilities"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "sheet_ability_uses_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sheet_ability_uses_log_id_fkey"
      columns: ["log_id"]
isOneToOne: false
      referencedRelation: "roll_log"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sheet_ability_uses_sheet_id_world_id_fkey"
      columns: ["sheet_id","world_id"]
isOneToOne: false
      referencedRelation: "character_sheets"
      referencedColumns: ["id","world_id"]
    }
                  ]
                },"sheet_events": {
                  Row: {
                    "created_at": string,"id": number,"page_id": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"page_id": string,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"page_id"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sheet_events_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sheet_events_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"sheet_field_changes": {
                  Row: {
                    "action": string,"after": NonNullable<Json>,"before": NonNullable<Json>,"created_at": string,"created_by": string | null,"field_id": string,"id": string,"sheet_id": string,"undone_at": string | null,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"after": NonNullable<Json>,"before": NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"field_id": string,"id"?: string,"sheet_id": string,"undone_at"?: string | null,"world_id": string
                  }
                  Update: {
                    "action"?: string,"after"?: NonNullable<Json>,"before"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"field_id"?: string,"id"?: string,"sheet_id"?: string,"undone_at"?: string | null,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sheet_field_changes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sheet_field_changes_field_id_world_id_fkey"
      columns: ["field_id","world_id"]
isOneToOne: false
      referencedRelation: "sheet_fields"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "sheet_field_changes_sheet_id_world_id_fkey"
      columns: ["sheet_id","world_id"]
isOneToOne: false
      referencedRelation: "character_sheets"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "sheet_field_changes_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"sheet_fields": {
                  Row: {
                    "archived_at": string | null,"config": NonNullable<Json>,"created_at": string,"formula": string | null,"id": string,"is_hidden": boolean,"key": string,"kind": Database["public"]['Enums']["sheet_field_kind"],"label": string,"module_id": string,"origin": Database["public"]['Enums']["sheet_field_origin"],"page_id": string | null,"position": string,"sheet_id": string,"updated_at": string,"updated_by": string | null,"value": NonNullable<Json>,"world_id": string,"sheet_field_snapshot": Json | null
                  }
                  ComputedFields: "sheet_field_snapshot"
                  Insert: {
                    "archived_at"?: string | null,"config"?: NonNullable<Json>,"created_at"?: string,"formula"?: string | null,"id"?: string,"is_hidden"?: boolean,"key": string,"kind": Database["public"]['Enums']["sheet_field_kind"],"label": string,"module_id": string,"origin"?: Database["public"]['Enums']["sheet_field_origin"],"page_id"?: string | null,"position"?: string,"sheet_id": string,"updated_at"?: string,"updated_by"?: string | null,"value"?: NonNullable<Json>,"world_id": string
                  }
                  Update: {
                    "archived_at"?: string | null,"config"?: NonNullable<Json>,"created_at"?: string,"formula"?: string | null,"id"?: string,"is_hidden"?: boolean,"key"?: string,"kind"?: Database["public"]['Enums']["sheet_field_kind"],"label"?: string,"module_id"?: string,"origin"?: Database["public"]['Enums']["sheet_field_origin"],"page_id"?: string | null,"position"?: string,"sheet_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"value"?: NonNullable<Json>,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sheet_fields_module_id_sheet_id_fkey"
      columns: ["module_id","sheet_id"]
isOneToOne: false
      referencedRelation: "sheet_modules"
      referencedColumns: ["id","sheet_id"]
    },{
      foreignKeyName: "sheet_fields_sheet_id_world_id_fkey"
      columns: ["sheet_id","world_id"]
isOneToOne: false
      referencedRelation: "character_sheets"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "sheet_fields_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"sheet_gm_notes": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"sheet_id": string,"title": string,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"created_at"?: string,"id"?: string,"sheet_id": string,"title"?: string,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"sheet_id"?: string,"title"?: string,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sheet_gm_notes_sheet_id_world_id_fkey"
      columns: ["sheet_id","world_id"]
isOneToOne: false
      referencedRelation: "character_sheets"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "sheet_gm_notes_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"sheet_import_refs": {
                  Row: {
                    "destino": string,"ref": string,"sheet_id": string,"tipo": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "destino": string,"ref": string,"sheet_id": string,"tipo": string,"world_id": string
                  }
                  Update: {
                    "destino"?: string,"ref"?: string,"sheet_id"?: string,"tipo"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sheet_import_refs_sheet_id_world_id_fkey"
      columns: ["sheet_id","world_id"]
isOneToOne: false
      referencedRelation: "character_sheets"
      referencedColumns: ["id","world_id"]
    }
                  ]
                },"sheet_imports": {
                  Row: {
                    "antes": NonNullable<Json>,"creado": NonNullable<Json>,"created_at": string,"id": string,"resultado": NonNullable<Json>,"seq": number,"sheet_id": string,"source": string,"undone_at": string | null,"user_id": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "antes": NonNullable<Json>,"creado": NonNullable<Json>,"created_at"?: string,"id": string,"resultado": NonNullable<Json>,"seq"?: never,"sheet_id": string,"source"?: string,"undone_at"?: string | null,"user_id": string,"world_id": string
                  }
                  Update: {
                    "antes"?: NonNullable<Json>,"creado"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"resultado"?: NonNullable<Json>,"seq"?: never,"sheet_id"?: string,"source"?: string,"undone_at"?: string | null,"user_id"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sheet_imports_sheet_id_world_id_fkey"
      columns: ["sheet_id","world_id"]
isOneToOne: false
      referencedRelation: "character_sheets"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "sheet_imports_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"sheet_items": {
                  Row: {
                    "catalog_item_id": string | null,"created_at": string,"deleted_at": string | null,"description": string,"equipped": boolean,"grade": number | null,"id": string,"name": string,"page_id": string | null,"pending_to_sheet_id": string | null,"position": string,"quantity": number,"rarity": string | null,"sheet_id": string,"slot_cost": number,"slot_key": string | null,"split_from_item_id": string | null,"types": (string)[],"updated_at": string,"updated_by": string | null,"uses": number | null,"world_id": string,"return_sheet_item": undefined | null,"sheet_import_object_snapshot": Json | null,"sheet_item_assert_live": undefined | null
                  }
                  ComputedFields: "return_sheet_item" | "sheet_import_object_snapshot" | "sheet_item_assert_live"
                  Insert: {
                    "catalog_item_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"description"?: string,"equipped"?: boolean,"grade"?: number | null,"id"?: string,"name": string,"page_id"?: string | null,"pending_to_sheet_id"?: string | null,"position"?: string,"quantity"?: number,"rarity"?: string | null,"sheet_id": string,"slot_cost"?: number,"slot_key"?: string | null,"split_from_item_id"?: string | null,"types"?: (string)[],"updated_at"?: string,"updated_by"?: string | null,"uses"?: number | null,"world_id": string
                  }
                  Update: {
                    "catalog_item_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"description"?: string,"equipped"?: boolean,"grade"?: number | null,"id"?: string,"name"?: string,"page_id"?: string | null,"pending_to_sheet_id"?: string | null,"position"?: string,"quantity"?: number,"rarity"?: string | null,"sheet_id"?: string,"slot_cost"?: number,"slot_key"?: string | null,"split_from_item_id"?: string | null,"types"?: (string)[],"updated_at"?: string,"updated_by"?: string | null,"uses"?: number | null,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sheet_items_catalog_item_fkey"
      columns: ["catalog_item_id"]
isOneToOne: false
      referencedRelation: "world_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sheet_items_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sheet_items_pending_to_sheet_id_world_id_fkey"
      columns: ["pending_to_sheet_id","world_id"]
isOneToOne: false
      referencedRelation: "character_sheets"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "sheet_items_sheet_id_world_id_fkey"
      columns: ["sheet_id","world_id"]
isOneToOne: false
      referencedRelation: "character_sheets"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "sheet_items_split_from_item_id_fkey"
      columns: ["split_from_item_id"]
isOneToOne: false
      referencedRelation: "sheet_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sheet_items_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"sheet_modules": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"group": string,"hud": boolean,"id": string,"is_public": boolean,"key": string,"label": string,"page_id": string | null,"position": string,"sheet_id": string,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"group": string,"hud"?: boolean,"id"?: string,"is_public"?: boolean,"key": string,"label": string,"page_id"?: string | null,"position"?: string,"sheet_id": string,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"group"?: string,"hud"?: boolean,"id"?: string,"is_public"?: boolean,"key"?: string,"label"?: string,"page_id"?: string | null,"position"?: string,"sheet_id"?: string,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sheet_modules_sheet_id_world_id_fkey"
      columns: ["sheet_id","world_id"]
isOneToOne: false
      referencedRelation: "character_sheets"
      referencedColumns: ["id","world_id"]
    }
                  ]
                },"sheet_prefs": {
                  Row: {
                    "layout": NonNullable<Json>,"reminders": NonNullable<Json>,"sheet_id": string,"tabs": NonNullable<Json>,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "layout"?: NonNullable<Json>,"reminders"?: NonNullable<Json>,"sheet_id": string,"tabs"?: NonNullable<Json>,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "layout"?: NonNullable<Json>,"reminders"?: NonNullable<Json>,"sheet_id"?: string,"tabs"?: NonNullable<Json>,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sheet_prefs_sheet_id_fkey"
      columns: ["sheet_id"]
isOneToOne: true
      referencedRelation: "character_sheets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sheet_prefs_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"sheet_sends": {
                  Row: {
                    "id": string,"made_id": string | null,"received_at": string,"user_id": string,"world_id": string
                  }
                  Insert: {
                    "id": string,"made_id"?: string | null,"received_at"?: string,"user_id": string,"world_id": string
                  }
                  Update: {
                    "id"?: string,"made_id"?: string | null,"received_at"?: string,"user_id"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sheet_sends_user_id_fkey"
      columns: ["user_id"]
      isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sheet_sends_world_id_fkey"
      columns: ["world_id"]
      isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"sheet_tab_pages": {
                  Row: {
                    "created_at": string,"page_id": string,"sheet_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"page_id": string,"sheet_id": string
                  }
                  Update: {
                    "created_at"?: string,"page_id"?: string,"sheet_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sheet_tab_pages_page_id_fkey"
      columns: ["page_id"]
isOneToOne: true
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sheet_tab_pages_sheet_id_fkey"
      columns: ["sheet_id"]
isOneToOne: false
      referencedRelation: "character_sheets"
      referencedColumns: ["id"]
    }
                  ]
                },"sheet_temp_effects": {
                  Row: {
                    "ability_id": string | null,"created_at": string,"duration_kind": string,"id": string,"is_active": boolean,"name": string,"position": string,"rounds_left": number | null,"sheet_id": string,"updated_at": string,"updated_by": string | null,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ability_id"?: string | null,"created_at"?: string,"duration_kind": string,"id"?: string,"is_active"?: boolean,"name": string,"position"?: string,"rounds_left"?: number | null,"sheet_id": string,"updated_at"?: string,"updated_by"?: string | null,"world_id": string
                  }
                  Update: {
                    "ability_id"?: string | null,"created_at"?: string,"duration_kind"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"position"?: string,"rounds_left"?: number | null,"sheet_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sheet_temp_effects_ability_id_fkey"
      columns: ["ability_id"]
isOneToOne: false
      referencedRelation: "sheet_abilities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sheet_temp_effects_sheet_id_world_id_fkey"
      columns: ["sheet_id","world_id"]
isOneToOne: false
      referencedRelation: "character_sheets"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "sheet_temp_effects_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"sheet_templates": {
                  Row: {
                    "created_at": string,"definition": NonNullable<Json>,"id": string,"kind": string,"name": string,"preset": string | null,"updated_at": string,"version": number,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"definition": NonNullable<Json>,"id"?: string,"kind"?: string,"name": string,"preset"?: string | null,"updated_at"?: string,"version"?: number,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"definition"?: NonNullable<Json>,"id"?: string,"kind"?: string,"name"?: string,"preset"?: string | null,"updated_at"?: string,"version"?: number,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sheet_templates_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"sheet_todos": {
                  Row: {
                    "body": string,"created_at": string,"created_by": string | null,"done": boolean,"group_name": string,"id": string,"sheet_id": string,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"created_by"?: string | null,"done"?: boolean,"group_name"?: string,"id"?: string,"sheet_id": string,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"created_by"?: string | null,"done"?: boolean,"group_name"?: string,"id"?: string,"sheet_id"?: string,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sheet_todos_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sheet_todos_sheet_id_world_id_fkey"
      columns: ["sheet_id","world_id"]
isOneToOne: false
      referencedRelation: "character_sheets"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "sheet_todos_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"templates": {
                  Row: {
                    "base_key": string | null,"blocks": NonNullable<Json>,"collection_id": string | null,"created_at": string,"created_by": string | null,"description": string,"expansion_id": string | null,"icon": string | null,"id": string,"infobox": NonNullable<Json>,"is_default": boolean,"kind": string,"name": string,"updated_at": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "base_key"?: string | null,"blocks"?: NonNullable<Json>,"collection_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string,"expansion_id"?: string | null,"icon"?: string | null,"id"?: string,"infobox"?: NonNullable<Json>,"is_default"?: boolean,"kind": string,"name": string,"updated_at"?: string,"world_id": string
                  }
                  Update: {
                    "base_key"?: string | null,"blocks"?: NonNullable<Json>,"collection_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string,"expansion_id"?: string | null,"icon"?: string | null,"id"?: string,"infobox"?: NonNullable<Json>,"is_default"?: boolean,"kind"?: string,"name"?: string,"updated_at"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "templates_collection_id_world_id_fkey"
      columns: ["collection_id","world_id"]
isOneToOne: false
      referencedRelation: "collections"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "templates_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "templates_expansion_fkey"
      columns: ["expansion_id","world_id"]
isOneToOne: false
      referencedRelation: "expansions"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "templates_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"themes": {
                  Row: {
                    "background": NonNullable<Json>,"campaign_id": string | null,"colors": NonNullable<Json>,"created_at": string,"fonts": NonNullable<Json>,"id": string,"preset": string | null,"shape": NonNullable<Json>,"updated_at": string,"updated_by": string | null,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "background"?: NonNullable<Json>,"campaign_id"?: string | null,"colors"?: NonNullable<Json>,"created_at"?: string,"fonts"?: NonNullable<Json>,"id"?: string,"preset"?: string | null,"shape"?: NonNullable<Json>,"updated_at"?: string,"updated_by"?: string | null,"world_id": string
                  }
                  Update: {
                    "background"?: NonNullable<Json>,"campaign_id"?: string | null,"colors"?: NonNullable<Json>,"created_at"?: string,"fonts"?: NonNullable<Json>,"id"?: string,"preset"?: string | null,"shape"?: NonNullable<Json>,"updated_at"?: string,"updated_by"?: string | null,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "themes_campaign_id_world_id_fkey"
      columns: ["campaign_id","world_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "themes_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "themes_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"timeline_events": {
                  Row: {
                    "copy_group": string | null,"created_at": string,"eff_owner_user_id": string | null,"eff_visibility": Database["public"]['Enums']["visibility_level"],"eff_visible_to": (string)[],"end_day": number | null,"expansion_id": string | null,"id": string,"lane_id": string | null,"page_id": string | null,"playthrough_id": string | null,"precision": string,"start_day": number,"summary": string,"timeline_id": string,"title": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility_level"],"visible_to": (string)[],"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "copy_group"?: string | null,"created_at"?: string,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"end_day"?: number | null,"expansion_id"?: string | null,"id"?: string,"lane_id"?: string | null,"page_id"?: string | null,"playthrough_id"?: string | null,"precision": string,"start_day": number,"summary"?: string,"timeline_id": string,"title": string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id": string
                  }
                  Update: {
                    "copy_group"?: string | null,"created_at"?: string,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"end_day"?: number | null,"expansion_id"?: string | null,"id"?: string,"lane_id"?: string | null,"page_id"?: string | null,"playthrough_id"?: string | null,"precision"?: string,"start_day"?: number,"summary"?: string,"timeline_id"?: string,"title"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "timeline_events_expansion_id_world_id_fkey"
      columns: ["expansion_id","world_id"]
isOneToOne: false
      referencedRelation: "expansions"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "timeline_events_lane_id_timeline_id_fkey"
      columns: ["lane_id","timeline_id"]
isOneToOne: false
      referencedRelation: "timeline_lanes"
      referencedColumns: ["id","timeline_id"]
    },{
      foreignKeyName: "timeline_events_page_id_world_id_fkey"
      columns: ["page_id","world_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "timeline_events_playthrough_fk"
      columns: ["playthrough_id","world_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "timeline_events_timeline_id_world_id_fkey"
      columns: ["timeline_id","world_id"]
isOneToOne: false
      referencedRelation: "timelines"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "timeline_events_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"timeline_lanes": {
                  Row: {
                    "color": string,"id": string,"name": string,"position": string,"timeline_id": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color": string,"id"?: string,"name": string,"position"?: string,"timeline_id": string,"world_id": string
                  }
                  Update: {
                    "color"?: string,"id"?: string,"name"?: string,"position"?: string,"timeline_id"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "timeline_lanes_timeline_id_world_id_fkey"
      columns: ["timeline_id","world_id"]
isOneToOne: false
      referencedRelation: "timelines"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "timeline_lanes_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"timelines": {
                  Row: {
                    "calendar_id": string,"created_at": string,"description": string,"eff_owner_user_id": string | null,"eff_visibility": Database["public"]['Enums']["visibility_level"],"eff_visible_to": (string)[],"id": string,"name": string,"position": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility_level"],"visible_to": (string)[],"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "calendar_id": string,"created_at"?: string,"description"?: string,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"id"?: string,"name": string,"position"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id": string
                  }
                  Update: {
                    "calendar_id"?: string,"created_at"?: string,"description"?: string,"eff_owner_user_id"?: string | null,"eff_visibility"?: Database["public"]['Enums']["visibility_level"],"eff_visible_to"?: (string)[],"id"?: string,"name"?: string,"position"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["visibility_level"],"visible_to"?: (string)[],"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "timelines_calendar_id_world_id_fkey"
      columns: ["calendar_id","world_id"]
isOneToOne: false
      referencedRelation: "calendars"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "timelines_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"world_abilities": {
                  Row: {
                    "category": string | null,"combat": Json | null,"costs": NonNullable<Json>,"created_at": string,"description": string,"id": string,"is_public": boolean,"level": number | null,"name": string,"notify": string,"page_id": string | null,"position": string,"range_text": string | null,"recovery": string,"updated_at": string,"updated_by": string | null,"use_kind": string | null,"use_mode": string,"use_name": string | null,"use_rounds": number | null,"uses_max": number | null,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string | null,"combat"?: Json | null,"costs"?: NonNullable<Json>,"created_at"?: string,"description"?: string,"id"?: string,"is_public"?: boolean,"level"?: number | null,"name": string,"notify"?: string,"page_id"?: string | null,"position"?: string,"range_text"?: string | null,"recovery"?: string,"updated_at"?: string,"updated_by"?: string | null,"use_kind"?: string | null,"use_mode"?: string,"use_name"?: string | null,"use_rounds"?: number | null,"uses_max"?: number | null,"world_id": string
                  }
                  Update: {
                    "category"?: string | null,"combat"?: Json | null,"costs"?: NonNullable<Json>,"created_at"?: string,"description"?: string,"id"?: string,"is_public"?: boolean,"level"?: number | null,"name"?: string,"notify"?: string,"page_id"?: string | null,"position"?: string,"range_text"?: string | null,"recovery"?: string,"updated_at"?: string,"updated_by"?: string | null,"use_kind"?: string | null,"use_mode"?: string,"use_name"?: string | null,"use_rounds"?: number | null,"uses_max"?: number | null,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "world_abilities_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "world_abilities_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "world_abilities_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"world_creators": {
                  Row: {
                    "absence_noticed_at": string | null,"created_at": string,"email": string | null,"id": string,"is_admin": boolean,"last_seen_at": string | null,"max_bytes": number,"max_worlds": number,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "absence_noticed_at"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"is_admin"?: boolean,"last_seen_at"?: string | null,"max_bytes"?: number,"max_worlds"?: number,"user_id"?: string | null
                  }
                  Update: {
                    "absence_noticed_at"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"is_admin"?: boolean,"last_seen_at"?: string | null,"max_bytes"?: number,"max_worlds"?: number,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "world_creators_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"world_items": {
                  Row: {
                    "created_at": string,"description": string,"grade": number | null,"id": string,"is_public": boolean,"name": string,"page_id": string | null,"position": string,"quantity": number,"rarity": string | null,"slot_cost": number,"slot_key": string | null,"types": (string)[],"updated_at": string,"updated_by": string | null,"uses": number | null,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"grade"?: number | null,"id"?: string,"is_public"?: boolean,"name": string,"page_id"?: string | null,"position"?: string,"quantity"?: number,"rarity"?: string | null,"slot_cost"?: number,"slot_key"?: string | null,"types"?: (string)[],"updated_at"?: string,"updated_by"?: string | null,"uses"?: number | null,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"grade"?: number | null,"id"?: string,"is_public"?: boolean,"name"?: string,"page_id"?: string | null,"position"?: string,"quantity"?: number,"rarity"?: string | null,"slot_cost"?: number,"slot_key"?: string | null,"types"?: (string)[],"updated_at"?: string,"updated_by"?: string | null,"uses"?: number | null,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "world_items_page_id_fkey"
      columns: ["page_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "world_items_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "world_items_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"world_leftovers": {
                  Row: {
                    "deleted_at": string,"folder": string,"owner_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "deleted_at"?: string,"folder": string,"owner_id"?: string | null
                  }
                  Update: {
                    "deleted_at"?: string,"folder"?: string,"owner_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "world_leftovers_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"world_members": {
                  Row: {
                    "active_participation_id": string | null,"current_playthrough_id": string | null,"joined_at": string,"role": Database["public"]['Enums']["member_role"],"user_id": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active_participation_id"?: string | null,"current_playthrough_id"?: string | null,"joined_at"?: string,"role"?: Database["public"]['Enums']["member_role"],"user_id": string,"world_id": string
                  }
                  Update: {
                    "active_participation_id"?: string | null,"current_playthrough_id"?: string | null,"joined_at"?: string,"role"?: Database["public"]['Enums']["member_role"],"user_id"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "world_members_active_participation_id_world_id_fkey"
      columns: ["active_participation_id","world_id"]
isOneToOne: false
      referencedRelation: "participations"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "world_members_current_playthrough_fkey"
      columns: ["current_playthrough_id","world_id"]
isOneToOne: false
      referencedRelation: "playthroughs"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "world_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "world_members_world_id_fkey"
      columns: ["world_id"]
isOneToOne: false
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"world_restores": {
                  Row: {
                    "created_at": string,"expected": NonNullable<Json>,"loaded": NonNullable<Json>,"report": NonNullable<Json>,"source": string,"step": number,"updated_at": string,"user_id": string,"world_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expected": NonNullable<Json>,"loaded"?: NonNullable<Json>,"report"?: NonNullable<Json>,"source": string,"step"?: number,"updated_at"?: string,"user_id": string,"world_id": string
                  }
                  Update: {
                    "created_at"?: string,"expected"?: NonNullable<Json>,"loaded"?: NonNullable<Json>,"report"?: NonNullable<Json>,"source"?: string,"step"?: number,"updated_at"?: string,"user_id"?: string,"world_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "world_restores_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "world_restores_world_id_fkey"
      columns: ["world_id"]
isOneToOne: true
      referencedRelation: "worlds"
      referencedColumns: ["id"]
    }
                  ]
                },"worlds": {
                  Row: {
                    "ability_use_policy": string,"combat_stat_map": NonNullable<Json>,"combat_system": string,"created_at": string,"default_sheet_template_id": string | null,"deleted_at": string | null,"description": string | null,"effect_recipe": NonNullable<Json>,"id": string,"journals_folder_id": string | null,"mini_models_folder_id": string | null,"name": string,"notify_reveals": boolean,"owner_id": string,"settings": NonNullable<Json>,"slug": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ability_use_policy"?: string,"combat_stat_map"?: NonNullable<Json>,"combat_system"?: string,"created_at"?: string,"default_sheet_template_id"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"effect_recipe"?: NonNullable<Json>,"id"?: string,"journals_folder_id"?: string | null,"mini_models_folder_id"?: string | null,"name": string,"notify_reveals"?: boolean,"owner_id": string,"settings"?: NonNullable<Json>,"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "ability_use_policy"?: string,"combat_stat_map"?: NonNullable<Json>,"combat_system"?: string,"created_at"?: string,"default_sheet_template_id"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"effect_recipe"?: NonNullable<Json>,"id"?: string,"journals_folder_id"?: string | null,"mini_models_folder_id"?: string | null,"name"?: string,"notify_reveals"?: boolean,"owner_id"?: string,"settings"?: NonNullable<Json>,"slug"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "worlds_default_sheet_template_fkey"
      columns: ["default_sheet_template_id","id"]
isOneToOne: false
      referencedRelation: "sheet_templates"
      referencedColumns: ["id","world_id"]
    },{
      foreignKeyName: "worlds_journals_folder_id_fkey"
      columns: ["journals_folder_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "worlds_mini_models_folder_id_fkey"
      columns: ["mini_models_folder_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "worlds_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_sheet_item":
{ Args: { "p_item_id": string }; Returns: undefined
                           },
"active_scope":
{ Args: { "p_world_id": string }; Returns: Record<string, unknown>
                           },
"acts_as_gm":
{ Args: { "p_world_id": string }; Returns: boolean
                           },
"add_journal_note":
{ Args: { "p_new_title": string,"p_participation_id": string,"p_text": string }; Returns: string
                           },
"add_note_to_layer":
{ Args: { "p_note_id": string }; Returns: string
                           },
"add_sheet_ability_category":
{ Args: { "p_category": string,"p_sheet_id": string }; Returns: undefined
                           },
"add_sheet_field":
{ Args: { "p_config"?: Json,"p_key": string,"p_kind": Database["public"]['Enums']["sheet_field_kind"],"p_label": string,"p_module_id": string }; Returns: string
                           },
"add_temp_effect":
{ Args: { "p_duration_kind": string,"p_lines"?: Json,"p_name": string,"p_rounds": number,"p_sheet_id": string }; Returns: string
                           },
"address_slug":
{ Args: { "p_text": string }; Returns: string
                           },
"advance_sheet_round":
{ Args: { "p_sheet_id": string }; Returns: Json
                           },
"advance_world_restore":
{ Args: { "p_world_id": string }; Returns: Json
                           },
"ai_allowed_functions":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"ai_collections":
{ Args: { "p_collection_id"?: string,"p_from"?: number }; Returns: Json
                           },
"ai_connection":
{ Args: Record<PropertyKey, never>; Returns: {
              "client_id": string,
"conversation_requests": number,
"created_at": string,
"expires_at": string,
"id": string,
"last_used_at": string | null,
"minute_requests": number,
"minute_started_at": string | null,
"name": string,
"revoked_at": string | null,
"scopes": (string)[],
"user_id": string,
"world_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "agent_connections"
        isOneToOne: true
        isSetofReturn: false
      } },
"ai_connection_status":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"ai_gm_reads_secrets":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"ai_list_pages":
{ Args: { "p_folder_id"?: string,"p_from"?: number }; Returns: Json
                           },
"ai_my_journal":
{ Args: { "p_from"?: number }; Returns: Json
                           },
"ai_my_sheet":
{ Args: { "p_from"?: number,"p_sheet_id"?: string }; Returns: Json
                           },
"ai_page_ref":
{ Args: { "p_page": Json,"p_titles": Json }; Returns: Json
                           },
"ai_page_state":
{ Args: { "p_page_id": string }; Returns: Json
                           },
"ai_page_titles":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"ai_pages":
{ Args: Record<PropertyKey, never>; Returns: {
              "collection_id": string,"created_at": string,"id": string,"journal_participation_id": string,"kind": Database["public"]['Enums']["page_kind"],"page_position": string,"title": string
            }[]
                           },
"ai_paragraph_ref":
{ Args: { "p_block_id": string,"p_type": string }; Returns: string
                           },
"ai_property_value":
{ Args: { "p_config": Json,"p_type": string,"p_value": Json }; Returns: Json
                           },
"ai_propose_journal":
{ Args: { "p_changes"?: Json,"p_journal_id"?: string,"p_page_id"?: string,"p_summary": string,"p_text"?: string,"p_title"?: string }; Returns: Json
                           },
"ai_propose_sheet":
{ Args: { "p_data": Json,"p_sheet_id"?: string,"p_summary": string }; Returns: Json
                           },
"ai_propose_wiki":
{ Args: { "p_changes"?: Json,"p_page_id"?: string,"p_parent_id"?: string,"p_summary": string,"p_text"?: string,"p_title"?: string }; Returns: Json
                           },
"ai_quests":
{ Args: { "p_from"?: number }; Returns: Json
                           },
"ai_read_page":
{ Args: { "p_from"?: number,"p_page_id": string }; Returns: Json
                           },
"ai_rolls":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"ai_save_proposal":
{ Args: { "p_conn": Omit<Database["public"]['Tables']["agent_connections"]['Row'], Database["public"]['Tables']["agent_connections"]['ComputedFields']>,"p_notice_page_id": string,"p_ops": Json,"p_page_id": string,"p_participation_id": string,"p_seen": Json,"p_sheet_id": string,"p_summary": string,"p_target": string }; Returns: Json
                           },
"ai_save_wiki_proposal":
{ Args: { "p_changes": Json,"p_page_id": string,"p_parent_id": string,"p_summary": string,"p_text": string,"p_title": string }; Returns: Json
                           },
"ai_search":
{ Args: { "p_query": string }; Returns: Json
                           },
"ai_sheet_changes":
{ Args: { "p_world_id": string }; Returns: Json
                           },
"ai_slice":
{ Args: { "p_from": number,"p_items": Json }; Returns: Json
                           },
"ai_text_blocks":
{ Args: { "p_text": string }; Returns: {
              "content": Json,"n": number,"type": string
            }[]
                           },
"ai_timelines":
{ Args: { "p_from"?: number,"p_timeline_id"?: string }; Returns: Json
                           },
"ai_wiki_target":
{ Args: { "p_page_id"?: string }; Returns: boolean
                           },
"ai_world_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"app_schema_version":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"app_usage":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"apply_block_ops":
{ Args: { "p_ops": Json,"p_page_id": string }; Returns: undefined
                           },
"apply_sheet_template":
{ Args: { "p_sheet_ids": (string)[],"p_template_id": string }; Returns: number
                           },
"apply_template_missing":
{ Args: { "p_page_ids": (string)[],"p_template_id": string }; Returns: Json
                           },
"apply_view_as":
{ Args: { "p_participation_id": string,"p_world_id": string }; Returns: undefined
                           },
"approve_proposal":
{ Args: { "p_id": string,"p_picks": (string)[] }; Returns: Database["public"]['Enums']["request_status"]
                           },
"assert_page_gm":
{ Args: { "p_page_id": string }; Returns: string
                           },
"assert_page_template_gm":
{ Args: { "p_template_id": string }; Returns: string
                           },
"assert_sheet_template_gm":
{ Args: { "p_template_id": string }; Returns: string
                           },
"assign_character_player":
{ Args: { "p_character_id": string,"p_user_id": string }; Returns: undefined
                           },
"assign_mini_sheet":
{ Args: { "p_owner_participation_id": string,"p_sheet_id": string }; Returns: undefined
                           },
"atlas_gm_info":
{ Args: { "p_playthrough_id"?: string,"p_world_id": string }; Returns: Json
                           },
"atlas_import_state":
{ Args: { "p_world_id": string }; Returns: Json
                           },
"audiences_belong_to_world":
{ Args: { "p_audiences": (string)[],"p_world_id": string }; Returns: boolean
                           },
"beast_template_definition":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"block_plain_text":
{ Args: { "p_content": Json,"p_resolve"?: boolean,"p_world_id": string }; Returns: string
                           },
"block_restore_is_identical":
{ Args: { "p_content": Json,"p_id": string,"p_page_id": string,"p_type": string }; Returns: boolean
                           },
"build_participation_sheet":
{ Args: { "p_copy_from"?: string,"p_folder_position"?: string,"p_page_position"?: string,"p_participation_id": string,"p_template_id"?: string }; Returns: string
                           },
"can_clean_file":
{ Args: { "p_name": string }; Returns: boolean
                           },
"can_create_worlds":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"can_read_asset":
{ Args: { "p_asset_id": string }; Returns: boolean
                           },
"can_read_world_object":
{ Args: { "p_name": string }; Returns: boolean
                           },
"can_see":
{ Args: { "p_eff_visibility": Database["public"]['Enums']["visibility_level"],"p_eff_visible_to": (string)[],"p_owner_user_id": string,"p_world_id": string }; Returns: boolean
                           },
"can_see_collection":
{ Args: { "p_collection_id": string }; Returns: boolean
                           },
"can_see_page":
{ Args: { "p_page_id": string }; Returns: boolean
                           },
"can_use_sheet_image":
{ Args: { "p_asset_id": string,"p_is_gm": boolean,"p_world_id": string }; Returns: boolean
                           },
"cancel_sheet_item":
{ Args: { "p_item_id": string }; Returns: undefined
                           },
"canonical_mentions":
{ Args: { "p_node": Json }; Returns: Json
                           },
"card_exists":
{ Args: { "p_board_id": string,"p_dungeon_id": string,"p_map_id": string,"p_page_id": string,"p_world_id": string }; Returns: boolean
                           },
"cards_visible":
{ Args: { "p_boards": (string)[],"p_dungeons": (string)[],"p_maps": (string)[],"p_member": boolean,"p_pages": (string)[],"p_parts": (string)[],"p_sees_all": boolean,"p_viewer": string,"p_world_id": string }; Returns: {
              "card": Json,"card_id": string,"card_type": string,"title": string
            }[]
                           },
"catalog_assert_gm":
{ Args: { "p_world_id": string }; Returns: undefined
                           },
"change_sheet_field":
{ Args: { "p_field_id": string,"p_value": Json }; Returns: Json
                           },
"character_hand_over":
{ Args: { "p_character_id": string,"p_new": string,"p_old": string }; Returns: undefined
                           },
"character_has_player":
{ Args: { "p_character_id": string }; Returns: boolean
                           },
"check_ai_request":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"clear_roll_log":
{ Args: { "p_all"?: boolean,"p_playthrough_id": string,"p_session_id"?: string,"p_world_id": string }; Returns: number
                           },
"close_idle_sessions":
{ Args: { "p_playthrough_id": string }; Returns: undefined
                           },
"combat_ability_is_valid":
{ Args: { "p_combat": Json }; Returns: boolean
                           },
"combine_visibility":
{ Args: { "p_child_to": (string)[],"p_child_visibility": Database["public"]['Enums']["visibility_level"],"p_parent_owner": string,"p_parent_to": (string)[],"p_parent_visibility": Database["public"]['Enums']["visibility_level"] }; Returns: Record<string, unknown>
                           },
"connect_agent":
{ Args: { "p_client_id": string,"p_days"?: number,"p_name": string,"p_propose"?: boolean,"p_world_id": string }; Returns: string
                           },
"convert_sheet_currency":
{ Args: { "p_amount": number,"p_from": string,"p_sheet_id": string,"p_to": string }; Returns: Json
                           },
"convert_sheet_field":
{ Args: { "p_field_id": string,"p_force"?: boolean,"p_kind": Database["public"]['Enums']["sheet_field_kind"] }; Returns: string
                           },
"copied_audiences":
{ Args: { "p_from_participation": string,"p_to_participation": string,"p_visible_to": (string)[] }; Returns: (string)[]
                           },
"copied_visibility":
{ Args: { "p_from_playthrough": string,"p_visibility": Database["public"]['Enums']["visibility_level"],"p_visible_to": (string)[] }; Returns: Database["public"]['Enums']["visibility_level"]
                           },
"copy_event_to_playthroughs":
{ Args: { "p_event_id": string,"p_playthrough_ids": (string)[] }; Returns: (string)[]
                           },
"copy_item_page":
{ Args: { "p_playthrough_id": string,"p_source_page": string,"p_title": string,"p_visibility": Database["public"]['Enums']["visibility_level"],"p_visible_to": (string)[],"p_world_id": string }; Returns: string
                           },
"create_catalog_item":
{ Args: { "p_name": string,"p_world_id": string }; Returns: string
                           },
"create_character_invite":
{ Args: { "p_character_id": string }; Returns: string
                           },
"create_journal_entry":
{ Args: { "p_participation_id": string,"p_position"?: string,"p_title": string }; Returns: string
                           },
"create_knowledge_request":
{ Args: { "p_evidence_page_ids"?: (string)[],"p_message": string,"p_page_id": string,"p_source_block_id"?: string }; Returns: string
                           },
"create_knowledge_request_from_mention":
{ Args: { "p_evidence_page_ids"?: (string)[],"p_message": string,"p_ref": string }; Returns: string
                           },
"create_manual_link":
{ Args: { "p_color": string,"p_directed": boolean,"p_label": string,"p_source": string,"p_target": string,"p_visibility"?: Database["public"]['Enums']["visibility_level"],"p_visible_to"?: (string)[],"p_world_id": string }; Returns: number
                           },
"create_mini_sheet":
{ Args: { "p_name": string,"p_owner_participation_id"?: string,"p_playthrough_id": string,"p_template_id"?: string }; Returns: string
                           },
"create_page_from_template":
{ Args: { "p_collection_id"?: string,"p_parent_id"?: string,"p_position"?: string,"p_template_id": string,"p_title": string }; Returns: string
                           },
"create_page_template":
{ Args: { "p_base_key"?: string,"p_content"?: Json,"p_description"?: string,"p_icon"?: string,"p_kind": string,"p_name": string,"p_world_id": string }; Returns: string
                           },
"create_participation_sheet":
{ Args: { "p_copy_from"?: string,"p_folder_position"?: string,"p_page_position"?: string,"p_participation_id": string,"p_template_id"?: string }; Returns: string
                           },
"create_save_point":
{ Args: { "p_kind"?: string,"p_label"?: string,"p_page_id": string }; Returns: string
                           },
"create_sheet_ability":
{ Args: { "p_name": string,"p_sheet_id": string }; Returns: string
                           },
"create_sheet_item":
{ Args: { "p_name": string,"p_sheet_id": string }; Returns: string
                           },
"create_sheet_tab_page":
{ Args: { "p_sheet_id": string,"p_title": string }; Returns: string
                           },
"create_sheet_template":
{ Args: { "p_from_template"?: string,"p_kind"?: string,"p_name": string,"p_world_id": string }; Returns: string
                           },
"create_unassigned_character":
{ Args: { "p_name": string,"p_playthrough_id": string }; Returns: {
              "character_id": string,"participation_id": string,"sheet_id": string
            }[]
                           },
"create_world_ability":
{ Args: { "p_name": string,"p_world_id": string }; Returns: string
                           },
"create_world_mini":
{ Args: { "p_name": string,"p_template_id": string,"p_world_id": string }; Returns: string
                           },
"default_effect_recipe":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"delete_atlas_map":
{ Args: { "p_map_id": string }; Returns: boolean
                           },
"delete_catalog_item":
{ Args: { "p_id": string }; Returns: undefined
                           },
"delete_manual_link":
{ Args: { "p_link_id": number }; Returns: undefined
                           },
"delete_mini_sheet":
{ Args: { "p_sheet_id": string }; Returns: undefined
                           },
"delete_page_layer":
{ Args: { "p_layer_id": string }; Returns: undefined
                           },
"delete_page_note":
{ Args: { "p_note_id": string }; Returns: undefined
                           },
"delete_sheet_ability":
{ Args: { "p_id": string }; Returns: undefined
                           },
"delete_sheet_field":
{ Args: { "p_field_id": string }; Returns: undefined
                           },
"delete_sheet_gm_note":
{ Args: { "p_note_id": string }; Returns: undefined
                           },
"delete_sheet_item":
{ Args: { "p_item_id": string }; Returns: undefined
                           },
"delete_sheet_template":
{ Args: { "p_template_id": string }; Returns: undefined
                           },
"delete_sheet_todo":
{ Args: { "p_todo_id": string }; Returns: undefined
                           },
"delete_world_ability":
{ Args: { "p_id": string }; Returns: undefined
                           },
"delete_world_mini":
{ Args: { "p_sheet_id": string }; Returns: undefined
                           },
"dice_terms":
{ Args: { "p_expression": string }; Returns: {
              "count": number,"ord": number,"sides": number
            }[]
                           },
"directs_world":
{ Args: { "p_world_id": string }; Returns: boolean
                           },
"discard_template_draft":
{ Args: { "p_page_id": string }; Returns: undefined
                           },
"discard_world_restore":
{ Args: { "p_world_id": string }; Returns: undefined
                           },
"disconnect_agent":
{ Args: { "p_id": string }; Returns: string
                           },
"dismiss_mini_sheet":
{ Args: { "p_sheet_id": string }; Returns: undefined
                           },
"dungeon_advance_turn":
{ Args: { "p_dungeon_id": string,"p_playthrough_id": string }; Returns: undefined
                           },
"dungeon_door_is_valid":
{ Args: { "p_floor_id": string,"p_side": string,"p_x": number,"p_y": number }; Returns: boolean
                           },
"dungeon_floor_player_view":
{ Args: { "p_floor_id": string,"p_playthrough_id": string }; Returns: Json
                           },
"dungeon_floor_visible":
{ Args: { "p_floor_id": string,"p_playthrough_id": string }; Returns: string
                           },
"dungeon_move_party":
{ Args: { "p_dungeon_id": string,"p_playthrough_id": string,"p_reveal": boolean,"p_room_id": string }; Returns: undefined
                           },
"dungeon_move_token":
{ Args: { "p_col": number,"p_floor_id": string,"p_reveal": boolean,"p_row": number,"p_token_id": string }; Returns: undefined
                           },
"dungeon_notify_if_seen":
{ Args: { "p_dungeon_id": string,"p_playthrough_id": string }; Returns: undefined
                           },
"dungeon_player_access":
{ Args: { "p_playthrough_id": string }; Returns: string
                           },
"dungeon_player_digest":
{ Args: { "p_dungeon_id": string,"p_playthrough_id": string }; Returns: string
                           },
"duplicate_page_template":
{ Args: { "p_template_id": string }; Returns: string
                           },
"effect_assert_source":
{ Args: { "p_id": string,"p_kind": string }; Returns: Record<string, unknown>
                           },
"effect_line_is_of":
{ Args: { "p_id": string,"p_kind": string,"p_line": Omit<Database["public"]['Tables']["effect_lines"]['Row'], Database["public"]['Tables']["effect_lines"]['ComputedFields']> }; Returns: boolean
                           },
"effect_line_sheet":
{ Args: { "p_ability": string,"p_field": string,"p_item": string,"p_temp": string }; Returns: string
                           },
"effect_lines_shape_is_valid":
{ Args: { "p_lines": Json }; Returns: boolean
                           },
"effect_recipe_is_valid":
{ Args: { "p_recipe": Json }; Returns: boolean
                           },
"effect_step_exists":
{ Args: { "p_sheet_id": string,"p_step": string,"p_world_id": string }; Returns: boolean
                           },
"effect_target_is_hidden":
{ Args: { "p_sheet_id": string,"p_target": string }; Returns: boolean
                           },
"effect_target_is_valid":
{ Args: { "p_sheet_id": string,"p_target": string,"p_visible_only": boolean }; Returns: boolean
                           },
"effect_target_is_valid_public":
{ Args: { "p_sheet_id": string,"p_target": string }; Returns: boolean
                           },
"empty_trash":
{ Args: { "p_world_id": string }; Returns: undefined
                           },
"end_game_session":
{ Args: { "p_playthrough_id": string,"p_world_id": string }; Returns: string
                           },
"ensure_ability_page":
{ Args: { "p_id": string }; Returns: string
                           },
"ensure_catalog_page":
{ Args: { "p_id": string }; Returns: string
                           },
"ensure_item_page":
{ Args: { "p_item_id": string }; Returns: string
                           },
"ensure_world_ability_page":
{ Args: { "p_id": string }; Returns: string
                           },
"expand_audiences":
{ Args: { "p_audiences": (string)[],"p_world_id": string }; Returns: (string)[]
                           },
"expansion_parts":
{ Args: { "p_expansion_id": string }; Returns: (string)[]
                           },
"export_world_count":
{ Args: { "p_table": string,"p_world_id": string }; Returns: number
                           },
"export_world_from":
{ Args: { "p_table": string }; Returns: string
                           },
"export_world_rows":
{ Args: { "p_limit": number,"p_offset": number,"p_order": (string)[],"p_table": string,"p_world_id": string }; Returns: Json
                           },
"export_world_table_ok":
{ Args: { "p_table": string }; Returns: boolean
                           },
"export_world_via":
{ Args: { "p_table": string }; Returns: Record<string, unknown>
                           },
"f_unaccent":
{ Args: { "p_text": string }; Returns: string
                           },
"find_page_blocks":
{ Args: { "p_limit"?: number,"p_page_id": string,"p_query": string }; Returns: {
              "id": string,"label": string,"type": string
            }[]
                           },
"find_pages":
{ Args: { "p_limit"?: number,"p_query": string,"p_world_id": string }; Returns: {
              "crumbs": Json,"icon": string,"id": string,"kind": Database["public"]['Enums']["page_kind"],"matched_alias": string,"title": string
            }[]
                           },
"forget_trashed_playthroughs":
{ Args: { "p_playthrough_ids": (string)[] }; Returns: undefined
                           },
"formula_refs":
{ Args: { "p_expression": string }; Returns: (string)[]
                           },
"generate_invite_code":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"get_atlas":
{ Args: { "p_as_participation"?: string,"p_map_id": string,"p_world_id": string }; Returns: Json
                           },
"get_atlas_versions":
{ Args: { "p_map_id": string }; Returns: Json
                           },
"get_audit_log":
{ Args: { "p_actor"?: string,"p_before"?: number,"p_limit"?: number,"p_op"?: string,"p_page_id"?: string,"p_playthrough_id"?: string,"p_session_id"?: string,"p_via"?: string,"p_world_id": string }; Returns: {
              "actor_name": string,"agent_name": string,"at": string,"id": number,"new_row": Json,"old_row": Json,"op": string,"page_id": string,"page_title": string,"row_id": string,"table_name": string,"via": string
            }[]
                           },
"get_board":
{ Args: { "p_as_participation"?: string,"p_board_id": string,"p_world_id": string }; Returns: Json
                           },
"get_calendars":
{ Args: { "p_as_participation"?: string,"p_world_id": string }; Returns: Json
                           },
"get_catalog_effect_lines":
{ Args: { "p_world_id": string }; Returns: Json
                           },
"get_catalog_options":
{ Args: { "p_world_id": string }; Returns: Json
                           },
"get_collection_entries":
{ Args: { "p_as_participation"?: string,"p_collection_id": string }; Returns: Json
                           },
"get_default_template_id":
{ Args: { "p_collection_id": string }; Returns: string
                           },
"get_graph":
{ Args: { "p_as_participation"?: string,"p_center_page_id"?: string,"p_collection_ids"?: (string)[],"p_hops"?: number,"p_include_orphans"?: boolean,"p_world_id": string }; Returns: Json
                           },
"get_invite_preview":
{ Args: { "p_code": string }; Returns: {
              "already_in_playthrough": boolean,"campaign_name": string,"character_name": string,"is_gm": boolean,"my_characters": Json,"playthrough_name": string,"world_name": string,"world_slug": string
            }[]
                           },
"get_owned_minis":
{ Args: { "p_as_participation"?: string,"p_sheet_id": string }; Returns: Json
                           },
"get_page_address":
{ Args: { "p_page_id": string }; Returns: string
                           },
"get_page_anchors":
{ Args: { "p_as_participation"?: string,"p_page_id": string,"p_world_id": string }; Returns: Json
                           },
"get_page_backlinks":
{ Args: { "p_as_participation"?: string,"p_page_id": string }; Returns: {
              "block_id": string,"known_by_active": boolean,"snippet": string,"source_icon": string,"source_page_id": string,"source_title": string
            }[]
                           },
"get_page_badges":
{ Args: { "p_as_participation"?: string,"p_page_id": string }; Returns: Json
                           },
"get_page_blocks":
{ Args: { "p_as_participation"?: string,"p_page_id": string }; Returns: {
              "block_position": string,"content": Json,"id": string,"known_by_active": boolean,"parent_block_id": string,"props": Json,"type": string,"updated_at": string,"visibility": Database["public"]['Enums']["visibility_level"],"visible_to": (string)[]
            }[]
                           },
"get_page_history":
{ Args: { "p_limit"?: number,"p_page_id": string }; Returns: Json
                           },
"get_page_infobox":
{ Args: { "p_as_participation"?: string,"p_page_id": string }; Returns: Json
                           },
"get_page_layers":
{ Args: { "p_as_participation"?: string,"p_page_id": string,"p_world_id": string }; Returns: Json
                           },
"get_page_links":
{ Args: { "p_as_participation"?: string,"p_page_id": string,"p_world_id": string }; Returns: Json
                           },
"get_page_locked_variables":
{ Args: { "p_as_participation"?: string,"p_page_id": string }; Returns: (string)[]
                           },
"get_page_notes":
{ Args: { "p_as_participation"?: string,"p_page_id": string,"p_world_id": string }; Returns: Json
                           },
"get_page_playthrough_events":
{ Args: { "p_as_participation"?: string,"p_page_id": string }; Returns: Json
                           },
"get_page_preview":
{ Args: { "p_as_participation"?: string,"p_page_id": string }; Returns: Json
                           },
"get_page_templates":
{ Args: { "p_world_id": string }; Returns: Json
                           },
"get_page_view":
{ Args: { "p_as_participation"?: string,"p_page_id": string }; Returns: {
              "breadcrumbs": Json,"icon": string,"id": string,"kind": Database["public"]['Enums']["page_kind"],"known_by_active": boolean,"title": string,"visibility": Database["public"]['Enums']["visibility_level"],"visible_to": (string)[],"world_id": string
            }[]
                           },
"get_player_dungeon":
{ Args: { "p_dungeon_id": string,"p_floor_id"?: string,"p_playthrough_id": string }; Returns: Json
                           },
"get_playthrough_minis":
{ Args: { "p_playthrough_id": string }; Returns: Json
                           },
"get_quest_diary":
{ Args: { "p_as_participation"?: string,"p_world_id": string }; Returns: Json
                           },
"get_roll_log":
{ Args: { "p_as_participation"?: string,"p_before"?: string,"p_limit"?: number,"p_playthrough_id"?: string,"p_world_id": string }; Returns: {
              "by_gm": boolean,"character_name": string,"created_at": string,"dice": Json,"expression": string,"id": string,"kind": string,"message": string,"mine": boolean,"modifiers": Json,"offline": boolean,"original_formula": string,"player_name": string,"playthrough_id": string,"secret": boolean,"session_id": string,"session_number": number,"session_title": string,"source_label": string,"undone_at": string,"visibility": Database["public"]['Enums']["roll_visibility"]
            }[]
                           },
"get_session_report":
{ Args: { "p_session_id": string }; Returns: Json
                           },
"get_session_summaries":
{ Args: { "p_world_id": string }; Returns: {
                             "page_id": string,"session_id": string
                           }[]
                           },
"get_sheet":
{ Args: { "p_as_participation"?: string,"p_sheet_id": string }; Returns: Json
                           },
"get_sheet_abilities":
{ Args: { "p_as_participation"?: string,"p_sheet_id": string }; Returns: Json
                           },
"get_sheet_address":
{ Args: { "p_sheet_id": string }; Returns: string
                           },
"get_sheet_effects":
{ Args: { "p_as_participation"?: string,"p_sheet_id": string }; Returns: Json
                           },
"get_sheet_field_changes":
{ Args: { "p_sheet_id": string }; Returns: Json
                           },
"get_sheet_gm_notes":
{ Args: { "p_sheet_id": string }; Returns: Json
                           },
"get_sheet_items":
{ Args: { "p_as_participation"?: string,"p_sheet_id": string }; Returns: Json
                           },
"get_sheet_layout":
{ Args: { "p_sheet_id": string }; Returns: Json
                           },
"get_sheet_locked_variables":
{ Args: { "p_as_participation"?: string,"p_sheet_id": string }; Returns: (string)[]
                           },
"get_sheet_reminders":
{ Args: { "p_sheet_id": string }; Returns: Json
                           },
"get_sheet_resource_history":
{ Args: { "p_as_participation"?: string,"p_sheet_id": string }; Returns: Json
                           },
"get_sheet_tab_page_ids":
{ Args: { "p_sheet_id": string }; Returns: (string)[]
                           },
"get_sheet_tabs":
{ Args: { "p_sheet_id": string }; Returns: Json
                           },
"get_sheet_todos":
{ Args: { "p_as_participation"?: string,"p_sheet_id": string }; Returns: Json
                           },
"get_template_draft":
{ Args: { "p_page_id": string }; Returns: Json
                           },
"get_template_fills":
{ Args: { "p_world_id": string }; Returns: Json
                           },
"get_timeline":
{ Args: { "p_as_participation"?: string,"p_timeline_id": string }; Returns: Json
                           },
"get_world_abilities":
{ Args: { "p_world_id": string }; Returns: Json
                           },
"get_world_effect_recipe":
{ Args: { "p_world_id": string }; Returns: Json
                           },
"get_world_minis":
{ Args: { "p_world_id": string }; Returns: Json
                           },
"get_world_tree":
{ Args: { "p_as_participation"?: string,"p_world_id": string }; Returns: {
              "collection_id": string,"icon": string,"id": string,"kind": Database["public"]['Enums']["page_kind"],"known_by_active": boolean,"own_collection_id": string,"page_position": string,"title": string,"visibility": Database["public"]['Enums']["visibility_level"],"visible_parent_id": string,"visible_to": (string)[]
            }[]
                           },
"gm_child_pages":
{ Args: { "p_page_id": string }; Returns: {
              "collection_id": string,"id": string,"kind": Database["public"]['Enums']["page_kind"]
            }[]
                           },
"gm_knowledge_requests":
{ Args: { "p_world_id": string }; Returns: {
              "created_at": string,"gm_message": string,"id": string,"message": string,"page_id": string,"page_title": string,"participation_label": string,"player_name": string,"resolved_at": string,"source_event": string,"source_quest": string,"status": Database["public"]['Enums']["request_status"]
            }[]
                           },
"gm_page_parent":
{ Args: { "p_page_id": string }; Returns: string
                           },
"gm_request":
{ Args: { "p_request_id": string }; Returns: {
              "created_at": string,
"evidence_page_ids": (string)[],
"gm_message": string | null,
"id": string,
"message": string,
"page_id": string,
"participation_id": string,
"requester_user_id": string,
"resolved_at": string | null,
"resolved_by": string | null,
"revealed": Json | null,
"source_block_id": string | null,
"source_event_id": string | null,
"source_quest_id": string | null,
"status": Database["public"]['Enums']["request_status"],
"target_block_id": string | null,
"world_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "knowledge_requests"
        isOneToOne: true
        isSetofReturn: false
      } },
"import_atlas":
{ Args: { "p_data": Json,"p_world_id": string }; Returns: undefined
                           },
"import_notion_batch":
{ Args: { "p_batch": Json,"p_import_id": string,"p_move_id": string,"p_participation_id": string,"p_seq": number }; Returns: Json
                           },
"import_sheet":
{ Args: { "p_data": Json,"p_import_id": string,"p_sheet_id": string }; Returns: Json
                           },
"install_mini_templates":
{ Args: { "p_world_id": string }; Returns: undefined
                           },
"install_sheet_presets":
{ Args: { "p_world_id": string }; Returns: undefined
                           },
"instantiate_template":
{ Args: { "p_collection_id"?: string,"p_parent_id"?: string,"p_position"?: string,"p_template_id": string,"p_title": string }; Returns: string
                           },
"is_ai_request":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_app_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_gm_world_folder":
{ Args: { "p_name": string }; Returns: boolean
                           },
"is_my_ability_page":
{ Args: { "p_page_id": string }; Returns: boolean
                           },
"is_my_item_page":
{ Args: { "p_page_id": string }; Returns: boolean
                           },
"is_my_journal_entry":
{ Args: { "p_page_id": string }; Returns: boolean
                           },
"is_my_notion_folder":
{ Args: { "p_name": string }; Returns: boolean
                           },
"is_my_portrait_path":
{ Args: { "p_name": string }; Returns: boolean
                           },
"is_my_restore_folder":
{ Args: { "p_name": string }; Returns: boolean
                           },
"is_my_sheet_page":
{ Args: { "p_page_id": string }; Returns: boolean
                           },
"is_my_sheet_tab_page":
{ Args: { "p_page_id": string }; Returns: boolean
                           },
"is_session_summary":
{ Args: { "p_page_id": string }; Returns: boolean
                           },
"is_uuid":
{ Args: { "p_text": string }; Returns: boolean
                           },
"is_valid_roll":
{ Args: { "p_dice": Json,"p_expression": string }; Returns: boolean
                           },
"join_playthrough":
{ Args: { "p_character_id"?: string,"p_character_name"?: string,"p_code": string }; Returns: {
              "participation_id": string,"world_slug": string
            }[]
                           },
"journal_companions":
{ Args: { "p_participation_id": string }; Returns: {
              "character_name": string,"participation_id": string,"player_name": string
            }[]
                           },
"journal_end_position":
{ Args: { "p_folder_id": string }; Returns: string
                           },
"journal_notebook":
{ Args: { "p_folder_id": string }; Returns: {
              "created_at": string,"id": string,"last_written_at": string,"session_title": string,"shared_with": (string)[],"title": string
            }[]
                           },
"journal_page_info":
{ Args: { "p_page_id": string }; Returns: Json
                           },
"journal_participation":
{ Args: { "p_owner_only": boolean,"p_participation_id": string }; Returns: Database["public"]['CompositeTypes']["journal_owner"]
                          SetofOptions: {
        from: "*"
        to: "journal_owner"
        isOneToOne: true
        isSetofReturn: false
      } },
"knowledge_request_review":
{ Args: { "p_request_id": string }; Returns: Json
                           },
"knowledge_request_source":
{ Args: { "p_request_id": string }; Returns: Json
                           },
"known_by_active":
{ Args: { "p_campaign_id": string,"p_eff_visibility": Database["public"]['Enums']["visibility_level"],"p_eff_visible_to": (string)[],"p_owner_user_id": string,"p_playthrough_id": string,"p_world_id": string }; Returns: boolean
                           },
"last_page_position":
{ Args: { "p_parent_id"?: string,"p_world_id": string }; Returns: string
                           },
"leftover_files":
{ Args: { "p_world_id"?: string }; Returns: string[]
                           },
"leftover_usage":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"like_escape":
{ Args: { "p_text": string }; Returns: string
                           },
"limit_to_expansion":
{ Args: { "eff_visibility": Database["public"]['Enums']["visibility_level"],"eff_visible_to": (string)[],"p_expansion_id": string }; Returns: Record<string, unknown>
                           },
"link_atlas_mark":
{ Args: { "p_mark_id": string,"p_page_id"?: string }; Returns: undefined
                           },
"list_boards":
{ Args: { "p_as_participation"?: string,"p_world_id": string }; Returns: Json
                           },
"list_player_dungeons":
{ Args: { "p_playthrough_id": string }; Returns: {
              "id": string,"name": string
            }[]
                           },
"list_sheet_imports":
{ Args: { "p_sheet_id": string }; Returns: Json
                           },
"list_timelines":
{ Args: { "p_as_participation"?: string,"p_world_id": string }; Returns: Json
                           },
"list_trash":
{ Args: { "p_world_id": string }; Returns: {
              "deleted_at": string,"id": string,"inner_count": number,"kind": Database["public"]['Enums']["page_kind"],"purge_at": string,"title": string
            }[]
                           },
"list_trashed_scopes":
{ Args: { "p_world_id": string }; Returns: {
              "campaign_name": string,"deleted_at": string,"id": string,"kind": string,"name": string,"purge_at": string
            }[]
                           },
"list_trashed_worlds":
{ Args: Record<PropertyKey, never>; Returns: {
              "bytes": number,"deleted_at": string,"files": number,"id": string,"name": string,"purge_at": string
            }[]
                           },
"live_combat_apply_views":
{ Args: { "p_playthrough_id": string,"p_views": Json,"p_world_id": string }; Returns: undefined
                           },
"make_event_common":
{ Args: { "p_event_id": string }; Returns: number
                           },
"map_visibility_info":
{ Args: { "p_map_id": string }; Returns: Json
                           },
"mark_notifications_read":
{ Args: { "p_ids"?: (string)[],"p_world_id": string }; Returns: undefined
                           },
"match_score":
{ Args: { "p_normalized": string,"p_query": string }; Returns: number
                           },
"max_pending_requests":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"mention_attrs_in_order":
{ Args: { "p_node": Json }; Returns: (Json)[]
                           },
"mention_ids_in_order":
{ Args: { "p_node": Json }; Returns: (string)[]
                           },
"mention_key":
{ Args: { "p_attrs": Json }; Returns: string
                           },
"mention_ref":
{ Args: { "p_block_id": string,"p_key": string,"p_occurrence": number }; Returns: string
                           },
"mention_ref_target":
{ Args: { "p_ref": string,"p_world_id": string }; Returns: string
                           },
"mentioned_page_ids":
{ Args: { "p_content": Json }; Returns: (string)[]
                           },
"merge_game_session":
{ Args: { "p_from": string,"p_into": string }; Returns: undefined
                           },
"mini_assert_manager":
{ Args: { "p_sheet_id": string }; Returns: undefined
                           },
"mini_card":
{ Args: { "p_role": string,"p_sheet_id": string }; Returns: Json
                           },
"mini_lock":
{ Args: { "p_sheet_id": string }; Returns: {
              "applied_version": number,
"created_at": string,
"dismissed_at": string | null,
"duration_kind": string | null,
"effect_recipe": Json | null,
"extra_ability_categories": (string)[],
"id": string,
"is_public": boolean,
"kind": string,
"name": string | null,
"owner_participation_id": string | null,
"page_id": string,
"participation_id": string | null,
"playthrough_id": string | null,
"portrait_asset_id": string | null,
"position": string,
"rounds_left": number | null,
"source_model_id": string | null,
"starred": boolean,
"template_id": string | null,
"updated_at": string,
"world_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "character_sheets"
        isOneToOne: true
        isSetofReturn: false
      } },
"mini_models_folder_for":
{ Args: { "p_world_id": string }; Returns: string
                           },
"mini_notify_owner":
{ Args: { "p_participation_id": string }; Returns: undefined
                           },
"mini_rest_duration":
{ Args: { "p_sheet_id": string }; Returns: string
                           },
"mini_round_duration":
{ Args: { "p_sheet_id": string }; Returns: string
                           },
"mini_sync_pages":
{ Args: { "p_sheet_id": string }; Returns: undefined
                           },
"model_create_empty":
{ Args: { "p_name": string,"p_template_id": string,"p_world_id": string }; Returns: string
                           },
"model_lock_gm":
{ Args: { "p_sheet_id": string }; Returns: {
              "applied_version": number,
"created_at": string,
"dismissed_at": string | null,
"duration_kind": string | null,
"effect_recipe": Json | null,
"extra_ability_categories": (string)[],
"id": string,
"is_public": boolean,
"kind": string,
"name": string | null,
"owner_participation_id": string | null,
"page_id": string,
"participation_id": string | null,
"playthrough_id": string | null,
"portrait_asset_id": string | null,
"position": string,
"rounds_left": number | null,
"source_model_id": string | null,
"starred": boolean,
"template_id": string | null,
"updated_at": string,
"world_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "character_sheets"
        isOneToOne: true
        isSetofReturn: false
      } },
"move_board_nodes":
{ Args: { "p_board_id": string,"p_nodes": Json }; Returns: number
                           },
"move_journal_day":
{ Args: { "p_block_ids": (string)[],"p_new_title"?: string,"p_positions": (string)[],"p_source_page_id": string,"p_target_page_id"?: string,"p_trash_source"?: boolean,"p_wrap_position"?: string,"p_wrap_title"?: string }; Returns: Json
                           },
"move_sheet_field":
{ Args: { "p_field_id": string,"p_module_id": string }; Returns: string
                           },
"my_active_expansion_ids":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"my_active_participation":
{ Args: { "p_world_id": string }; Returns: string
                           },
"my_active_playthrough_ids":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"my_agent_connections":
{ Args: Record<PropertyKey, never>; Returns: {
              "can_propose": boolean,"client_id": string,"created_at": string,"expired": boolean,"expires_at": string,"id": string,"is_gm": boolean,"last_used_at": string,"name": string,"world_name": string
            }[]
                           },
"my_gm_world_ids":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"my_knowledge_requests":
{ Args: { "p_world_id": string }; Returns: {
              "created_at": string,"evidence": Json,"gm_message": string,"id": string,"message": string,"page_id": string,"page_title": string,"participation_label": string,"resolved_at": string,"source_event": string,"source_quest": string,"source_snippet": string,"status": Database["public"]['Enums']["request_status"]
            }[]
                           },
"my_notifications":
{ Args: { "p_limit"?: number,"p_world_id": string }; Returns: {
              "created_at": string,"id": string,"kind": string,"page_id": string,"page_title": string,"read": boolean,"request_id": string,"status": Database["public"]['Enums']["request_status"],"who": string
            }[]
                           },
"my_participation_ids":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"my_pending_proposals":
{ Args: { "p_sheet_id"?: string,"p_world_id": string }; Returns: number
                           },
"my_playthrough_ids":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"my_proposals":
{ Args: { "p_world_id": string }; Returns: Json
                           },
"my_unread_notifications":
{ Args: { "p_world_id": string }; Returns: number
                           },
"my_world_ids":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"my_world_restore":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_world_usage":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"name_key":
{ Args: { "p_text": string }; Returns: string
                           },
"normalize_text":
{ Args: { "p_text": string }; Returns: string
                           },
"notice_absent_creators":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"notion_imports_list":
{ Args: { "p_participation_id": string }; Returns: Json
                           },
"notion_limits":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"open_atlas_editor":
{ Args: { "p_map_id": string,"p_world_id": string }; Returns: Json
                           },
"open_journal":
{ Args: { "p_folder_position"?: string,"p_participation_id": string,"p_root_position"?: string }; Returns: string
                           },
"open_template_draft":
{ Args: { "p_template_id": string }; Returns: string
                           },
"page_crumbs":
{ Args: { "p_page_id": string }; Returns: Json
                           },
"page_has_unsaved_changes":
{ Args: { "p_page_id": string }; Returns: boolean
                           },
"page_is_live":
{ Args: { "p_page_id": string }; Returns: boolean
                           },
"page_match_score":
{ Args: { "p_aliases": (string)[],"p_query": string,"p_title": string }; Returns: number
                           },
"page_snapshot":
{ Args: { "p_page_id": string }; Returns: Json
                           },
"page_template_content":
{ Args: { "p_page_id": string }; Returns: Json
                           },
"page_title_taken":
{ Args: { "p_title": string,"p_world_id": string }; Returns: boolean
                           },
"participation_knows":
{ Args: { "p_eff_visibility": Database["public"]['Enums']["visibility_level"],"p_eff_visible_to": (string)[],"p_owner_user_id": string,"p_participation_id": string }; Returns: boolean
                           },
"parts_seeing":
{ Args: { "p_eff_visibility": Database["public"]['Enums']["visibility_level"],"p_eff_visible_to": (string)[],"p_world_id": string }; Returns: (string)[]
                           },
"pin_graph_nodes":
{ Args: { "p_nodes": Json,"p_world_id": string }; Returns: number
                           },
"pin_unchosen":
{ Args: { "p_chosen": (string)[],"p_page_id": string,"p_parent_block_id": string,"p_part": string,"p_visibility": Database["public"]['Enums']["visibility_level"],"p_visible_to": (string)[] }; Returns: undefined
                           },
"place_beasts":
{ Args: { "p_beasts": Json,"p_playthrough_id": string }; Returns: number
                           },
"player_event":
{ Args: { "p_event_id": string }; Returns: {
              "copy_group": string | null,
"created_at": string,
"eff_owner_user_id": string | null,
"eff_visibility": Database["public"]['Enums']["visibility_level"],
"eff_visible_to": (string)[],
"end_day": number | null,
"expansion_id": string | null,
"id": string,
"lane_id": string | null,
"page_id": string | null,
"playthrough_id": string | null,
"precision": string,
"start_day": number,
"summary": string,
"timeline_id": string,
"title": string,
"updated_at": string,
"visibility": Database["public"]['Enums']["visibility_level"],
"visible_to": (string)[],
"world_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "timeline_events"
        isOneToOne: true
        isSetofReturn: false
      } },
"player_quest":
{ Args: { "p_playthrough_id": string,"p_quest_id": string }; Returns: {
              "campaign_id": string,
"created_at": string,
"expansion_id": string | null,
"id": string,
"page_id": string | null,
"position": string,
"requirements": string,
"rewards": string,
"suggested_end_day": number | null,
"suggested_start_day": number | null,
"title": string,
"updated_at": string,
"world_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "quests"
        isOneToOne: true
        isSetofReturn: false
      } },
"preview_sheet_import":
{ Args: { "p_data": Json,"p_sheet_id": string }; Returns: Json
                           },
"preview_sheet_template_apply":
{ Args: { "p_sheet_ids": (string)[],"p_template_id": string }; Returns: {
              "added": (string)[],"archived": (string)[],"conflicts": (string)[],"restored": (string)[],"sheet_id": string,"updated": (string)[]
            }[]
                           },
"preview_template_missing":
{ Args: { "p_source_page_id"?: string,"p_template_id": string }; Returns: Json
                           },
"property_value_text":
{ Args: { "p_config": Json,"p_type": Database["public"]['Enums']["property_type"],"p_value": Json }; Returns: string
                           },
"proposal_reachable":
{ Args: { "p": Omit<Database["public"]['Tables']["proposals"]['Row'], Database["public"]['Tables']["proposals"]['ComputedFields']> }; Returns: boolean
                           },
"pull_roulette":
{ Args: { "p_choice"?: number,"p_participation_id": string }; Returns: undefined
                           },
"purge_campaign":
{ Args: { "p_campaign_id": string }; Returns: undefined
                           },
"purge_expired_trash":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"purge_page":
{ Args: { "p_page_id": string }; Returns: undefined
                           },
"purge_playthrough":
{ Args: { "p_playthrough_id": string }; Returns: undefined
                           },
"purge_world":
{ Args: { "p_world_id": string }; Returns: undefined
                           },
"random_die":
{ Args: { "p_sides": number }; Returns: number
                           },
"recover_ability_uses":
{ Args: { "p_recoveries": (string)[],"p_sheet_id": string,"p_viewer": string }; Returns: number
                           },
"receive_journal_send":
{ Args: { "p_block_id"?: string,"p_blocks": Json,"p_id": string,"p_mark": string,"p_page_id"?: string,"p_participation_id": string,"p_seen"?: string,"p_title": string,"p_written_at": string }; Returns: Json
                           },
"receive_offline_roll":
{ Args: { "p_dice": Json,"p_expression": string,"p_id": string,"p_modifiers"?: Json,"p_original_formula"?: string,"p_participation_id": string,"p_rolled_at": string,"p_source_label"?: string,"p_visibility"?: Database["public"]['Enums']["roll_visibility"] }; Returns: undefined
                           },
"receive_sheet_sends":
{ Args: { "p_changes": Json,"p_sheet_id": string }; Returns: Json
                           },
"refresh_expansion":
{ Args: { "p_expansion_id": string }; Returns: undefined
                           },
"reject_proposal":
{ Args: { "p_id": string }; Returns: undefined
                           },
"reject_sheet_item":
{ Args: { "p_item_id": string }; Returns: undefined
                           },
"release_mini_sheet":
{ Args: { "p_sheet_id": string }; Returns: undefined
                           },
"remap_journal_mentions":
{ Args: { "p_block_ids": (string)[],"p_day_block": string,"p_node": Json,"p_source": string,"p_target": string }; Returns: Json
                           },
"remove_temp_effect":
{ Args: { "p_id": string }; Returns: undefined
                           },
"rename_game_session":
{ Args: { "p_session_id": string,"p_title": string }; Returns: undefined
                           },
"rename_journal_entry":
{ Args: { "p_page_id": string,"p_title": string }; Returns: undefined
                           },
"replace_floor_content":
{ Args: { "p_doors": Json,"p_floor_id": string,"p_rooms": Json }; Returns: undefined
                           },
"replace_room_content":
{ Args: { "p_content": Json,"p_room_id": string }; Returns: undefined
                           },
"request_from_event":
{ Args: { "p_event_id": string,"p_evidence_page_ids"?: (string)[],"p_message": string }; Returns: string
                           },
"request_from_quest":
{ Args: { "p_evidence_page_ids"?: (string)[],"p_message": string,"p_playthrough_id": string,"p_quest_id": string }; Returns: string
                           },
"require_person":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"require_world_gm":
{ Args: { "p_world_id": string }; Returns: undefined
                           },
"reset_campaign_theme":
{ Args: { "p_campaign_id": string,"p_world_id": string }; Returns: undefined
                           },
"resolve_block_mentions":
{ Args: { "p_block_id": string,"p_node": Json,"p_seen": Json,"p_world_id": string }; Returns: Record<string, unknown>
                           },
"resolve_knowledge_request":
{ Args: { "p_approve": boolean,"p_audience"?: (string)[],"p_block_ids"?: (string)[],"p_gm_message"?: string,"p_image_ids"?: (string)[],"p_property_ids"?: (string)[],"p_request_id": string }; Returns: Database["public"]['Enums']["request_status"]
                           },
"resolve_mentions":
{ Args: { "p_node": Json,"p_world_id": string }; Returns: Json
                           },
"resolve_page_address":
{ Args: { "p_scope": string,"p_title": string,"p_world_slug": string }; Returns: {
              "folder_title": string,"id": string,"kind": Database["public"]['Enums']["page_kind"],"scope_name": string,"title": string
            }[]
                           },
"resolve_page_short_id":
{ Args: { "p_short_id": string,"p_world_slug": string }; Returns: string
                           },
"resolve_relation":
{ Args: { "p_value": Json,"p_world_id": string }; Returns: Json
                           },
"resolve_sheet_address":
{ Args: { "p_name": string,"p_playthrough": string,"p_world_slug": string }; Returns: {
              "campaign_name": string,"character_name": string,"id": string,"playthrough_name": string
            }[]
                           },
"rest_sheet":
{ Args: { "p_sheet_id": string }; Returns: Json
                           },
"restore_atlas_version":
{ Args: { "p_version_id": string }; Returns: undefined
                           },
"restore_campaign":
{ Args: { "p_campaign_id": string }; Returns: undefined
                           },
"restore_hidden_mentions":
{ Args: { "p_node": Json,"p_world_id": string }; Returns: Json
                           },
"restore_mini_sheet":
{ Args: { "p_sheet_id": string }; Returns: undefined
                           },
"restore_page":
{ Args: { "p_page_id": string }; Returns: undefined
                           },
"restore_playthrough":
{ Args: { "p_playthrough_id": string }; Returns: undefined
                           },
"restore_save_point":
{ Args: { "p_batch_id": string }; Returns: string
                           },
"restore_sheet_ability":
{ Args: { "p_id": string }; Returns: undefined
                           },
"restore_sheet_item":
{ Args: { "p_item_id": string }; Returns: undefined
                           },
"restore_space_used":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"restore_world":
{ Args: { "p_world_id": string }; Returns: undefined
                           },
"restore_world_columns":
{ Args: { "p_table": string }; Returns: {
              "handling": string,"name": string,"required": boolean
            }[]
                           },
"restore_world_prune":
{ Args: { "p_world_id": string }; Returns: Json
                           },
"restore_world_rows":
{ Args: { "p_offset": number,"p_rows": Json,"p_table": string,"p_world_id": string }; Returns: number
                           },
"restore_world_schema":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"restore_world_tables":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"restore_world_tidy":
{ Args: { "p_world_id": string }; Returns: number
                           },
"restore_world_visibility":
{ Args: { "p_table": string,"p_world_id": string }; Returns: number
                           },
"return_sheet_item":
{ Args: { "p_item": Omit<Database["public"]['Tables']["sheet_items"]['Row'], Database["public"]['Tables']["sheet_items"]['ComputedFields']> }; Returns: undefined
                           },
"reveal_expansion_pages":
{ Args: { "p_expansion_id": string }; Returns: number
                           },
"review_ai_page":
{ Args: { "p_page_id": string }; Returns: undefined
                           },
"rich_plain_text":
{ Args: { "p_node": Json,"p_resolve"?: boolean,"p_world_id": string }; Returns: string
                           },
"roll_dice":
{ Args: { "p_expression": string,"p_modifiers"?: Json,"p_original_formula"?: string,"p_source_label"?: string,"p_source_page_id"?: string,"p_visibility"?: Database["public"]['Enums']["roll_visibility"],"p_world_id": string }; Returns: Json
                           },
"roulette_give":
{ Args: { "p_ability": Json,"p_participation_id": string,"p_world_id": string }; Returns: undefined
                           },
"save_atlas_edit":
{ Args: { "p_data": Json,"p_world_id": string }; Returns: Json
                           },
"save_calendar":
{ Args: { "p_config": Json,"p_epoch_day": number,"p_id": string,"p_moons": Json,"p_name": string,"p_world_id": string }; Returns: string
                           },
"save_item_to_catalog":
{ Args: { "p_item_id": string }; Returns: string
                           },
"save_live_combat":
{ Args: { "p_consumed"?: (string)[],"p_id": string,"p_pop"?: number,"p_state": Json,"p_status": string,"p_undo"?: string,"p_version": number,"p_views": Json }; Returns: number
                           },
"save_mention_aliases":
{ Args: { "p_block_id": string,"p_content": Json }; Returns: undefined
                           },
"save_mini_as_model":
{ Args: { "p_sheet_id": string }; Returns: string
                           },
"save_page_as_new_template":
{ Args: { "p_kind"?: string,"p_name": string,"p_page_id": string }; Returns: string
                           },
"save_page_as_template":
{ Args: { "p_name": string,"p_page_id": string }; Returns: string
                           },
"save_page_layer":
{ Args: { "p_body": string,"p_page_id": string,"p_scope": string,"p_scope_id": string,"p_visibility"?: Database["public"]['Enums']["visibility_level"],"p_visible_to"?: (string)[] }; Returns: string
                           },
"save_page_note":
{ Args: { "p_body": string,"p_note_id"?: string,"p_page_id": string,"p_shared_with"?: (string)[] }; Returns: string
                           },
"save_page_over_template":
{ Args: { "p_page_id": string,"p_template_id": string }; Returns: string
                           },
"save_page_over_template_filling":
{ Args: { "p_page_id": string,"p_page_ids": (string)[],"p_template_id": string }; Returns: Json
                           },
"save_roulette":
{ Args: { "p_give"?: Json,"p_playthrough_id": string,"p_state": Json,"p_take"?: (string)[],"p_version": number,"p_views"?: Json }; Returns: number
                           },
"save_sheet_ability_to_catalog":
{ Args: { "p_ability_id": string }; Returns: string
                           },
"save_sheet_gm_note":
{ Args: { "p_note_id": string,"p_sheet_id": string,"p_text": string,"p_title": string }; Returns: string
                           },
"save_sheet_template":
{ Args: { "p_definition": Json,"p_name": string,"p_template_id": string }; Returns: number
                           },
"save_sheet_todo":
{ Args: { "p_group": string,"p_sheet_id": string,"p_text": string,"p_todo_id": string }; Returns: string
                           },
"save_theme":
{ Args: { "p_background": Json,"p_campaign_id": string,"p_colors": Json,"p_fonts": Json,"p_preset"?: string,"p_shape": Json,"p_world_id": string }; Returns: undefined
                           },
"scope_knows":
{ Args: { "p_campaign": string,"p_campaign_id": string,"p_eff_visibility": Database["public"]['Enums']["visibility_level"],"p_eff_visible_to": (string)[],"p_owner_user_id": string,"p_part": string,"p_playthrough": string,"p_playthrough_id": string,"p_viewer": string }; Returns: boolean
                           },
"scope_sees":
{ Args: { "p_member": boolean,"p_owner": string,"p_parts": (string)[],"p_sees_all": boolean,"p_viewer": string,"p_visibility": Database["public"]['Enums']["visibility_level"],"p_visible_to": (string)[] }; Returns: boolean
                           },
"search_tsquery":
{ Args: { "p_query": string }; Returns: unknown
                           },
"search_world":
{ Args: { "p_as_participation"?: string,"p_limit"?: number,"p_query": string,"p_world_id": string }; Returns: {
              "block_id": string,"crumbs": Json,"icon": string,"kind": string,"page_id": string,"rank": number,"snippet": string,"title": string
            }[]
                           },
"send_combat_input":
{ Args: { "p_kind": string,"p_participation_id": string,"p_payload"?: Json }; Returns: undefined
                           },
"send_sheet_item":
{ Args: { "p_item_id": string,"p_quantity": number,"p_to_sheet_id": string }; Returns: string
                           },
"set_active_participation":
{ Args: { "p_participation_id": string }; Returns: undefined
                           },
"set_atlas_mark_audience":
{ Args: { "p_mark_id": string,"p_visibility": Database["public"]['Enums']["visibility_level"],"p_visible_to"?: (string)[] }; Returns: undefined
                           },
"set_campaign_start":
{ Args: { "p_campaign_id": string,"p_day": number }; Returns: undefined
                           },
"set_catalog_item_public":
{ Args: { "p_id": string,"p_public": boolean }; Returns: undefined
                           },
"set_cell_values":
{ Args: { "p_page_ids": (string)[],"p_property_id": string,"p_value": Json }; Returns: number
                           },
"set_character_cover":
{ Args: { "p_asset_id": string,"p_character_id": string }; Returns: undefined
                           },
"set_character_portrait":
{ Args: { "p_asset_id": string,"p_character_id": string }; Returns: undefined
                           },
"set_current_playthrough":
{ Args: { "p_playthrough_id"?: string,"p_world_id": string }; Returns: undefined
                           },
"set_default_calendar":
{ Args: { "p_id": string }; Returns: undefined
                           },
"set_default_page_template":
{ Args: { "p_on"?: boolean,"p_template_id": string }; Returns: undefined
                           },
"set_default_sheet_template":
{ Args: { "p_template_id": string,"p_world_id": string }; Returns: undefined
                           },
"set_effect_line_hidden":
{ Args: { "p_hidden": boolean,"p_line_id": string }; Returns: undefined
                           },
"set_effect_lines":
{ Args: { "p_lines": Json,"p_source_id": string,"p_source_kind": string }; Returns: undefined
                           },
"set_mini_portrait":
{ Args: { "p_asset_id": string,"p_sheet_id": string }; Returns: undefined
                           },
"set_pages_visibility":
{ Args: { "p_page_ids": (string)[],"p_visibility": Database["public"]['Enums']["visibility_level"] }; Returns: number
                           },
"set_personal_theme":
{ Args: { "p_preset": string }; Returns: undefined
                           },
"set_playthrough_today":
{ Args: { "p_day": number,"p_playthrough_id": string }; Returns: undefined
                           },
"set_quest_status":
{ Args: { "p_event_id"?: string,"p_playthrough_id": string,"p_quest_id": string,"p_status": string }; Returns: undefined
                           },
"set_sheet_ability_combat":
{ Args: { "p_combat": Json,"p_id": string }; Returns: undefined
                           },
"set_sheet_ability_hidden":
{ Args: { "p_hidden": boolean,"p_id": string }; Returns: undefined
                           },
"set_sheet_ability_nature":
{ Args: { "p_id": string,"p_nature": string }; Returns: undefined
                           },
"set_sheet_effect_recipe":
{ Args: { "p_recipe": Json,"p_sheet_id": string }; Returns: undefined
                           },
"set_sheet_field_hidden":
{ Args: { "p_field_id": string,"p_hidden": boolean }; Returns: undefined
                           },
"set_sheet_item_equipped":
{ Args: { "p_equipped": boolean,"p_item_id": string }; Returns: undefined
                           },
"set_sheet_layout":
{ Args: { "p_layout": Json,"p_sheet_id": string }; Returns: undefined
                           },
"set_sheet_module_public":
{ Args: { "p_module_id": string,"p_public": boolean }; Returns: undefined
                           },
"set_sheet_reminders":
{ Args: { "p_reminders": Json,"p_sheet_id": string }; Returns: undefined
                           },
"set_sheet_tabs":
{ Args: { "p_sheet_id": string,"p_tabs": Json }; Returns: undefined
                           },
"set_sheet_todo_done":
{ Args: { "p_done": boolean,"p_todo_id": string }; Returns: undefined
                           },
"set_use_world_themes":
{ Args: { "p_enabled": boolean }; Returns: undefined
                           },
"set_world_ability_combat":
{ Args: { "p_combat": Json,"p_id": string }; Returns: undefined
                           },
"set_world_ability_policy":
{ Args: { "p_policy": string,"p_world_id": string }; Returns: undefined
                           },
"set_world_ability_public":
{ Args: { "p_id": string,"p_public": boolean }; Returns: undefined
                           },
"set_world_combat_settings":
{ Args: { "p_stat_map": Json,"p_system": string,"p_world_id": string }; Returns: undefined
                           },
"set_world_effect_recipe":
{ Args: { "p_recipe": Json,"p_world_id": string }; Returns: undefined
                           },
"set_world_mini_public":
{ Args: { "p_public": boolean,"p_sheet_id": string }; Returns: undefined
                           },
"share_journal_entry":
{ Args: { "p_page_id": string,"p_with": (string)[] }; Returns: undefined
                           },
"sheet_abilities_public":
{ Args: { "p_sheet_id": string }; Returns: boolean
                           },
"sheet_ability_assert_live":
{ Args: { "p_ability": Omit<Database["public"]['Tables']["sheet_abilities"]['Row'], Database["public"]['Tables']["sheet_abilities"]['ComputedFields']> }; Returns: undefined
                           },
"sheet_ability_costs_are_valid":
{ Args: { "p_costs": Json,"p_is_gm": boolean,"p_sheet_id": string }; Returns: boolean
                           },
"sheet_ability_costs_shape_is_valid":
{ Args: { "p_costs": Json }; Returns: boolean
                           },
"sheet_ability_definition":
{ Args: { "p_preset": string }; Returns: Json
                           },
"sheet_ability_json":
{ Args: { "p_ability": Omit<Database["public"]['Tables']["sheet_abilities"]['Row'], Database["public"]['Tables']["sheet_abilities"]['ComputedFields']>,"p_viewer": string }; Returns: Json
                           },
"sheet_ability_last_use":
{ Args: { "p_sheet_id": string,"p_viewer": string }; Returns: Json
                           },
"sheet_ability_lines":
{ Args: { "p_ability": Omit<Database["public"]['Tables']["sheet_abilities"]['Row'], Database["public"]['Tables']["sheet_abilities"]['ComputedFields']>,"p_part": string,"p_viewer": string }; Returns: Json
                           },
"sheet_ability_lock":
{ Args: { "p_id": string }; Returns: {
              "catalog_ability_id": string | null,
"category": string | null,
"combat": Json | null,
"costs": NonNullable<Json>,
"created_at": string,
"deleted_at": string | null,
"description": string,
"id": string,
"is_active": boolean,
"is_hidden": boolean,
"level": number | null,
"name": string,
"nature": string | null,
"notify": string,
"page_id": string | null,
"position": string,
"range_text": string | null,
"recovery": string,
"sheet_id": string,
"starred": boolean,
"updated_at": string,
"updated_by": string | null,
"use_kind": string | null,
"use_mode": string,
"use_name": string | null,
"use_rounds": number | null,
"uses_current": number | null,
"uses_max": number | null,
"world_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "sheet_abilities"
        isOneToOne: true
        isSetofReturn: false
      } },
"sheet_ability_patch_is_valid":
{ Args: { "p_patch": Json }; Returns: boolean
                           },
"sheet_ability_policy":
{ Args: { "p_world_id": string }; Returns: string
                           },
"sheet_add_from_definition":
{ Args: { "p_definition": Json,"p_sheet_id": string }; Returns: undefined
                           },
"sheet_block_keys":
{ Args: { "p_content": Json,"p_type": string }; Returns: (string)[]
                           },
"sheet_coin_is_valid":
{ Args: { "p_value": Json }; Returns: boolean
                           },
"sheet_config_for":
{ Args: { "p_config": Json,"p_kind": Database["public"]['Enums']["sheet_field_kind"] }; Returns: Json
                           },
"sheet_converted_value":
{ Args: { "p_from": Database["public"]['Enums']["sheet_field_kind"],"p_to": Database["public"]['Enums']["sheet_field_kind"],"p_value": Json }; Returns: Json
                           },
"sheet_copy_content":
{ Args: { "p_source": string,"p_target": string }; Returns: undefined
                           },
"sheet_definition_is_valid":
{ Args: { "p_definition": Json }; Returns: boolean
                           },
"sheet_field_in_use":
{ Args: { "p_field": Omit<Database["public"]['Tables']["sheet_fields"]['Row'], Database["public"]['Tables']["sheet_fields"]['ComputedFields']>,"p_gm": boolean }; Returns: boolean
                           },
"sheet_field_log":
{ Args: { "p_action": string,"p_extra"?: Json,"p_old": Omit<Database["public"]['Tables']["sheet_fields"]['Row'], Database["public"]['Tables']["sheet_fields"]['ComputedFields']> }; Returns: string
                           },
"sheet_field_snapshot":
{ Args: { "p_field": Omit<Database["public"]['Tables']["sheet_fields"]['Row'], Database["public"]['Tables']["sheet_fields"]['ComputedFields']> }; Returns: Json
                           },
"sheet_field_text":
{ Args: { "p_kind": Database["public"]['Enums']["sheet_field_kind"],"p_value": Json }; Returns: string
                           },
"sheet_field_to_change":
{ Args: { "p_field_id": string }; Returns: {
              "archived_at": string | null,
"config": NonNullable<Json>,
"created_at": string,
"formula": string | null,
"id": string,
"is_hidden": boolean,
"key": string,
"kind": Database["public"]['Enums']["sheet_field_kind"],
"label": string,
"module_id": string,
"origin": Database["public"]['Enums']["sheet_field_origin"],
"page_id": string | null,
"position": string,
"sheet_id": string,
"updated_at": string,
"updated_by": string | null,
"value": NonNullable<Json>,
"world_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "sheet_fields"
        isOneToOne: true
        isSetofReturn: false
      } },
"sheet_field_to_notes":
{ Args: { "p_field_id": string }; Returns: string
                           },
"sheet_has_public_module":
{ Args: { "p_sheet_id": string }; Returns: boolean
                           },
"sheet_import_default":
{ Args: { "p_key": string,"p_template_id": string }; Returns: Json
                           },
"sheet_import_item_body":
{ Args: { "p_body": string,"p_item_id": string,"p_sheet": Omit<Database["public"]['Tables']["character_sheets"]['Row'], Database["public"]['Tables']["character_sheets"]['ComputedFields']> }; Returns: Json
                           },
"sheet_import_object_snapshot":
{ Args: { "p_item": Omit<Database["public"]['Tables']["sheet_items"]['Row'], Database["public"]['Tables']["sheet_items"]['ComputedFields']> }; Returns: Json
                           },
"sheet_import_object_valid":
{ Args: { "p": Json }; Returns: boolean
                           },
"sheet_import_plan":
{ Args: { "p_data": Json,"p_sheet": Omit<Database["public"]['Tables']["character_sheets"]['Row'], Database["public"]['Tables']["character_sheets"]['ComputedFields']> }; Returns: Json
                           },
"sheet_import_require_owner":
{ Args: { "p_sheet_id": string }; Returns: {
              "applied_version": number,
"created_at": string,
"dismissed_at": string | null,
"duration_kind": string | null,
"effect_recipe": Json | null,
"extra_ability_categories": (string)[],
"id": string,
"is_public": boolean,
"kind": string,
"name": string | null,
"owner_participation_id": string | null,
"page_id": string,
"participation_id": string | null,
"playthrough_id": string | null,
"portrait_asset_id": string | null,
"position": string,
"rounds_left": number | null,
"source_model_id": string | null,
"starred": boolean,
"template_id": string | null,
"updated_at": string,
"world_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "character_sheets"
        isOneToOne: true
        isSetofReturn: false
      } },
"sheet_import_rich":
{ Args: { "p_text": string }; Returns: Json
                           },
"sheet_import_state":
{ Args: { "p_default": Json,"p_new": Json,"p_old": Json }; Returns: string
                           },
"sheet_import_undo":
{ Args: { "p_import_id": string,"p_sheet": Omit<Database["public"]['Tables']["character_sheets"]['Row'], Database["public"]['Tables']["character_sheets"]['ComputedFields']> }; Returns: Json
                           },
"sheet_insert_field":
{ Args: { "p_config": Json,"p_key": string,"p_kind": Database["public"]['Enums']["sheet_field_kind"],"p_label": string,"p_module": Omit<Database["public"]['Tables']["sheet_modules"]['Row'], Database["public"]['Tables']["sheet_modules"]['ComputedFields']> }; Returns: string
                           },
"sheet_inventory_definition":
{ Args: { "p_preset": string }; Returns: Json
                           },
"sheet_item_assert_fits":
{ Args: { "p_item": Omit<Database["public"]['Tables']["sheet_items"]['Row'], Database["public"]['Tables']["sheet_items"]['ComputedFields']>,"p_slot_cost": number,"p_slot_key": string }; Returns: undefined
                           },
"sheet_item_assert_live":
{ Args: { "p_item": Omit<Database["public"]['Tables']["sheet_items"]['Row'], Database["public"]['Tables']["sheet_items"]['ComputedFields']> }; Returns: undefined
                           },
"sheet_item_assert_writer":
{ Args: { "p_sheet_id": string }; Returns: undefined
                           },
"sheet_item_json":
{ Args: { "p_item": Omit<Database["public"]['Tables']["sheet_items"]['Row'], Database["public"]['Tables']["sheet_items"]['ComputedFields']>,"p_with_page"?: boolean }; Returns: Json
                           },
"sheet_item_lock":
{ Args: { "p_item_id": string }; Returns: {
              "catalog_item_id": string | null,
"created_at": string,
"deleted_at": string | null,
"description": string,
"equipped": boolean,
"grade": number | null,
"id": string,
"name": string,
"page_id": string | null,
"pending_to_sheet_id": string | null,
"position": string,
"quantity": number,
"rarity": string | null,
"sheet_id": string,
"slot_cost": number,
"slot_key": string | null,
"split_from_item_id": string | null,
"types": (string)[],
"updated_at": string,
"updated_by": string | null,
"uses": number | null,
"world_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "sheet_items"
        isOneToOne: true
        isSetofReturn: false
      } },
"sheet_item_lock_transfer":
{ Args: { "p_as_receiver": boolean,"p_item_id": string }; Returns: {
              "catalog_item_id": string | null,
"created_at": string,
"deleted_at": string | null,
"description": string,
"equipped": boolean,
"grade": number | null,
"id": string,
"name": string,
"page_id": string | null,
"pending_to_sheet_id": string | null,
"position": string,
"quantity": number,
"rarity": string | null,
"sheet_id": string,
"slot_cost": number,
"slot_key": string | null,
"split_from_item_id": string | null,
"types": (string)[],
"updated_at": string,
"updated_by": string | null,
"uses": number | null,
"world_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "sheet_items"
        isOneToOne: true
        isSetofReturn: false
      } },
"sheet_item_patch_is_valid":
{ Args: { "p_patch": Json }; Returns: boolean
                           },
"sheet_items_readable":
{ Args: { "p_sheet_id": string }; Returns: boolean
                           },
"sheet_merge_abilities":
{ Args: { "p_definition": Json,"p_preset": string }; Returns: Json
                           },
"sheet_merge_field_value":
{ Args: { "p_field": Omit<Database["public"]['Tables']["sheet_fields"]['Row'], Database["public"]['Tables']["sheet_fields"]['ComputedFields']>,"p_value": Json }; Returns: Json
                           },
"sheet_merge_inventory":
{ Args: { "p_definition": Json,"p_preset": string }; Returns: Json
                           },
"sheet_merge_minis":
{ Args: { "p_definition": Json,"p_preset": string }; Returns: Json
                           },
"sheet_mini_preset_definition":
{ Args: { "p_preset": string }; Returns: Json
                           },
"sheet_minis_module_definition":
{ Args: { "p_preset": string }; Returns: Json
                           },
"sheet_notify":
{ Args: { "p_sheet_id": string }; Returns: undefined
                           },
"sheet_number_is_valid":
{ Args: { "p_value": Json }; Returns: boolean
                           },
"sheet_objects_public":
{ Args: { "p_sheet_id": string }; Returns: boolean
                           },
"sheet_position":
{ Args: { "p_index": number }; Returns: string
                           },
"sheet_preset_base_definition":
{ Args: { "p_preset": string }; Returns: Json
                           },
"sheet_preset_definition":
{ Args: { "p_preset": string }; Returns: Json
                           },
"sheet_preset_inventory_definition":
{ Args: { "p_preset": string }; Returns: Json
                           },
"sheet_resource_floor":
{ Args: { "p_config": Json,"p_max_hint"?: number,"p_value": Json }; Returns: number
                           },
"sheet_rest_step":
{ Args: { "p_sheet_id": string,"p_viewer": string }; Returns: Json
                           },
"sheet_round_step":
{ Args: { "p_sheet_id": string,"p_viewer": string }; Returns: Json
                           },
"sheet_row_readable":
{ Args: { "p_is_hidden": boolean,"p_is_public": boolean,"p_sheet_id": string }; Returns: boolean
                           },
"sheet_template_plan":
{ Args: { "p_definition": Json,"p_sheet_id": string }; Returns: {
              "action": string,"body": Json,"key": string,"module_key": string,"position": string,"scope": string
            }[]
                           },
"sheet_touch_session":
{ Args: { "p_sheet_id": string }; Returns: undefined
                           },
"sheet_value_is_valid":
{ Args: { "p_kind": Database["public"]['Enums']["sheet_field_kind"],"p_value": Json }; Returns: boolean
                           },
"sheet_viewer":
{ Args: { "p_as_participation"?: string,"p_sheet_id": string }; Returns: string
                           },
"sheet_write_field_value":
{ Args: { "p_field": Omit<Database["public"]['Tables']["sheet_fields"]['Row'], Database["public"]['Tables']["sheet_fields"]['ComputedFields']>,"p_value": Json }; Returns: Json
                           },
"sheets_folder_for":
{ Args: { "p_playthrough_id": string }; Returns: string
                           },
"start_change_batch":
{ Args: { "p_kind"?: string,"p_label"?: string,"p_world_id": string }; Returns: string
                           },
"start_game_session":
{ Args: { "p_folder_position"?: string,"p_page_position"?: string,"p_playthrough_id": string,"p_title"?: string,"p_world_id": string }; Returns: string
                           },
"start_live_combat":
{ Args: { "p_playthrough_id": string,"p_state": Json,"p_views": Json }; Returns: string
                           },
"start_world_restore":
{ Args: { "p_expected": Json,"p_name": string,"p_slug": string,"p_source": string }; Returns: Json
                           },
"status_config_for_viewer":
{ Args: { "p_config": Json,"p_sheet_id": string,"p_viewer": string }; Returns: Json
                           },
"status_effects_are_valid":
{ Args: { "p_effects": Json }; Returns: boolean
                           },
"take_catalog_item":
{ Args: { "p_item_id": string,"p_quantity": number,"p_sheet_id": string }; Returns: string
                           },
"take_proposal":
{ Args: { "p_id": string }; Returns: {
              "agent_connection_id": string | null,
"applied_batch_id": string | null,
"author_user_id": string,
"connection_name": string,
"created_at": string,
"gm_verified_at": string | null,
"gm_verified_by": string | null,
"id": string,
"ops": NonNullable<Json>,
"page_id": string | null,
"participation_id": string | null,
"reviewed_at": string | null,
"seen": NonNullable<Json>,
"sheet_id": string | null,
"status": Database["public"]['Enums']["request_status"],
"summary": string,
"target": string,
"world_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "proposals"
        isOneToOne: true
        isSetofReturn: false
      } },
"take_world_ability":
{ Args: { "p_ability_id": string,"p_sheet_id": string }; Returns: string
                           },
"take_world_mini":
{ Args: { "p_model_id": string,"p_owner_participation_id"?: string,"p_playthrough_id": string }; Returns: string
                           },
"template_audiences":
{ Args: { "p_ids": Json,"p_world_id": string }; Returns: (string)[]
                           },
"template_kind_for_name":
{ Args: { "p_name": string }; Returns: string
                           },
"template_missing":
{ Args: { "p_properties": Json,"p_template_id": string }; Returns: {
              "n": number,"page_id": string,"property": Json,"title": string,"world_id": string
            }[]
                           },
"text_match_score":
{ Args: { "p_query": string,"p_text": string }; Returns: number
                           },
"theme_font_ids":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"theme_problem":
{ Args: { "p_background": Json,"p_colors": Json,"p_fonts": Json,"p_shape": Json,"p_world_id": string }; Returns: string
                           },
"timeline_event_in_scope":
{ Args: { "p_is_gm": boolean,"p_parts": (string)[],"p_playthrough_id": string }; Returns: boolean
                           },
"timeline_sees":
{ Args: { "p_owner": string,"p_parts": (string)[],"p_user": string,"p_visibility": Database["public"]['Enums']["visibility_level"],"p_visible_to": (string)[] }; Returns: boolean
                           },
"title_hits":
{ Args: { "p_query": string,"p_world_id": string }; Returns: {
              "matched_alias": string,"page_id": string,"score": number
            }[]
                           },
"touch_game_session":
{ Args: { "p_create": boolean,"p_playthrough_id": string,"p_world_id": string }; Returns: string
                           },
"trash_campaign":
{ Args: { "p_campaign_id": string }; Returns: undefined
                           },
"trash_journal_entry":
{ Args: { "p_page_id": string }; Returns: undefined
                           },
"trash_page":
{ Args: { "p_page_id": string }; Returns: undefined
                           },
"trash_playthrough":
{ Args: { "p_playthrough_id": string }; Returns: undefined
                           },
"trash_scope_pages":
{ Args: { "p_at": string,"p_campaign_id": string,"p_playthrough_ids": (string)[],"p_world_id": string }; Returns: undefined
                           },
"trash_sheet_tab_page":
{ Args: { "p_page_id": string }; Returns: undefined
                           },
"trash_world":
{ Args: { "p_world_id": string }; Returns: undefined
                           },
"undo_ai_change":
{ Args: { "p_id": string }; Returns: undefined
                           },
"undo_notion_import":
{ Args: { "p_import_id": string }; Returns: Json
                           },
"undo_sheet_ability_use":
{ Args: { "p_sheet_id": string }; Returns: Json
                           },
"undo_sheet_field_change":
{ Args: { "p_change_id": string,"p_confirm"?: boolean }; Returns: string
                           },
"undo_sheet_import":
{ Args: { "p_import_id": string,"p_sheet_id": string }; Returns: Json
                           },
"undo_template_missing":
{ Args: { "p_batch_id": string }; Returns: Json
                           },
"unpin_graph_nodes":
{ Args: { "p_page_ids"?: (string)[],"p_world_id": string }; Returns: number
                           },
"update_catalog_item":
{ Args: { "p_id": string,"p_patch": Json }; Returns: undefined
                           },
"update_manual_link":
{ Args: { "p_color": string,"p_directed": boolean,"p_label": string,"p_link_id": number,"p_swap"?: boolean,"p_visibility": Database["public"]['Enums']["visibility_level"],"p_visible_to": (string)[] }; Returns: undefined
                           },
"update_mini_sheet":
{ Args: { "p_patch": Json,"p_sheet_id": string }; Returns: undefined
                           },
"update_sheet_ability":
{ Args: { "p_id": string,"p_patch": Json }; Returns: undefined
                           },
"update_sheet_field":
{ Args: { "p_config"?: Json,"p_field_id": string,"p_formula"?: string,"p_label": string }; Returns: undefined
                           },
"update_sheet_item":
{ Args: { "p_item_id": string,"p_patch": Json }; Returns: undefined
                           },
"update_temp_effect":
{ Args: { "p_id": string,"p_patch": Json }; Returns: undefined
                           },
"update_world_ability":
{ Args: { "p_id": string,"p_patch": Json }; Returns: undefined
                           },
"use_sheet_ability":
{ Args: { "p_confirm"?: boolean,"p_id": string,"p_maxes"?: Json }; Returns: Json
                           },
"use_sheet_block":
{ Args: { "p_block_id": string,"p_change": Json }; Returns: Json
                           },
"verify_ai_change":
{ Args: { "p_id": string }; Returns: undefined
                           },
"view_as_participation":
{ Args: { "p_world_id": string }; Returns: string
                           },
"view_as_parts":
{ Args: { "p_world_id": string }; Returns: (string)[]
                           },
"view_as_user":
{ Args: { "p_world_id": string }; Returns: string
                           },
"view_config_for":
{ Args: { "p_columns": (string)[],"p_config": Json }; Returns: Json
                           },
"viewer_scope":
{ Args: { "p_world_id": string }; Returns: Record<string, unknown>
                           },
"visible_page_title":
{ Args: { "p_page_id": string,"p_world_id": string }; Returns: string
                           },
"with_audience":
{ Args: { "p_audience": (string)[],"p_visibility": Database["public"]['Enums']["visibility_level"],"p_visible_to": (string)[] }; Returns: Record<string, unknown>
                           },
"withdraw_knowledge_request":
{ Args: { "p_request_id": string }; Returns: undefined
                           },
"world_ability_lines":
{ Args: { "p_ability_id": string,"p_gm": boolean,"p_part": string }; Returns: Json
                           },
"world_ability_patch_is_valid":
{ Args: { "p_patch": Json }; Returns: boolean
                           },
"world_bar_labels":
{ Args: { "p_world_id": string }; Returns: {
              "label": string,"uses": number
            }[]
                           }
"world_folder_has_room":
{ Args: { "p_name": string }; Returns: boolean
                           },
"world_has_room":
{ Args: { "p_bytes": number,"p_world_id": string }; Returns: boolean
                           },
          }
          Enums: {
            "asset_kind": "image"|"audio"|"map"|"other","campaign_status": "planned"|"active"|"finished","character_status": "active"|"retired"|"dead","member_role": "gm"|"player","page_kind": "page"|"folder"|"item"|"ability","participation_status": "active"|"left"|"dead","playthrough_status": "active"|"paused"|"finished","property_type": "text"|"number"|"select"|"checkbox"|"image"|"multi_select"|"relation"|"audio"|"date","request_status": "pending"|"approved"|"partially_approved"|"rejected","roll_visibility": "all"|"private"|"gm","sheet_field_kind": "number"|"dice"|"text"|"checkbox"|"resource"|"training"|"status"|"slot","sheet_field_origin": "template"|"player","visibility_level": "gm"|"all"|"custom"|"private"
          }
          CompositeTypes: {
            "journal_owner": {
                        "id": string | null,"world_id": string | null,"playthrough_id": string | null,"player_user_id": string | null,"character_name": string | null,"playthrough_name": string | null,"journal_page_id": string | null
                      }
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
            "asset_kind": ["image", "audio", "map", "other"],"campaign_status": ["planned", "active", "finished"],"character_status": ["active", "retired", "dead"],"member_role": ["gm", "player"],"page_kind": ["page", "folder", "item", "ability"],"participation_status": ["active", "left", "dead"],"playthrough_status": ["active", "paused", "finished"],"property_type": ["text", "number", "select", "checkbox", "image", "multi_select", "relation", "audio", "date"],"request_status": ["pending", "approved", "partially_approved", "rejected"],"roll_visibility": ["all", "private", "gm"],"sheet_field_kind": ["number", "dice", "text", "checkbox", "resource", "training", "status", "slot"],"sheet_field_origin": ["template", "player"],"visibility_level": ["gm", "all", "custom", "private"]
          }
        }
} as const
