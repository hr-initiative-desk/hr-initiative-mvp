# Contract: sealed lane enforced in the database (D-002, approved)

Status: approved by Mo, 2026-12-04. R-Tier 1: the Test Author writes `supabase/tests/rls.test.sql` (pgTAP) from this file first.

## Tables (draft)
| Table | Purpose | Read | Write |
|---|---|---|---|
| `workspaces` | One per demo visitor or team | members | owner |
| `workspace_members` | user, role (`owner`, `member`) | members of that workspace | owner |
| `meetings` | pasted notes, meeting date | **creator only** | creator, insert only |
| `proposals` | post-pass output, status (`open`, `approved`, `rejected`) | **creator only** | creator |
| `items` | board cards: title, detail, status, owner_name, due_date, `sealed`, created_by, source_quote | `can_read_item(id)` | via RPCs only |
| `item_access` | sealed item invites: item_id, user_id, accepted_at | the invitee and the item creator | item creator |
| `item_rasci` | role, person | `can_read_item(item_id)` | via RPCs |
| `item_events` | append-only log: actor, action, before, after, at; undo reads it | `can_read_item(item_id)` | insert only (trigger rejects update and delete) |
| `ai_calls` | model, prompt version, item ids touched, token counts, status | creator only | server only |

## The rule
```sql
create function public.can_read_item(p_item uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from items i
    where i.id = p_item
      and is_member(i.workspace_id)
      and (
        not i.sealed
        or i.created_by = auth.uid()
        or exists (select 1 from item_access a
                   where a.item_id = i.id and a.user_id = auth.uid() and a.accepted_at is not null)
      )
  );
$$;
```
`items` select policy: `using (can_read_item(id))`. Child tables use the same function on `item_id`. All writes go through `security definer` RPCs (`accept_proposal`, `move_item`, `undo_event`, `set_sealed`, `invite_to_item`) that check the same rule, so the client never writes `items` directly.

## Invariants the tests must prove
1. A workspace member who isn't the creator or an accepted invitee gets **zero rows** for a sealed item from `items`, `item_rasci` and `item_events`, through the API and through SQL with their JWT.
2. An invite that isn't accepted grants nothing.
3. `meetings` and `proposals` return zero rows to anyone but the creator, including workspace owners.
4. Update and delete on `item_events` fail for every role.
5. `board_shareable` (security invoker view used by any AI summary) never returns a sealed item, even for the creator.
6. Unsealing writes an `item_events` row; only the creator can unseal.
7. Anonymous demo users are isolated: visitor A can't see visitor B's workspace.

## Demo identities
Supabase anonymous sign-in. On first visit the app creates the visitor's anonymous session, a workspace, and the seeded meeting. "View as colleague" uses a second anonymous session held in a separate client (separate storage key), added to the workspace as a plain member and never invited to the sealed item. The toggle runs the identical query with that client and shows the row count. Production auth later: `linkIdentity` to email magic link, same `auth.uid()`, no migration.
