# PQRS Chat Master-Detail Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rework `src/pages/Tickets.tsx` (sidebar "PQRS") from a card-grid-plus-modal layout into a WhatsApp-style master-detail inbox (list of conversations on the left, message thread on the right), per the approved spec.

**Architecture:** Single-file rewrite of `src/pages/Tickets.tsx`. No new files, no changes to `src/lib/types.ts`, Supabase schema, `App.tsx`, `Layout.tsx`, or `Communications.tsx`. The chat reply thread is local component state only (not persisted).

**Tech Stack:** React 18 + TypeScript (Vite), Tailwind CSS, `lucide-react` icons, existing `@/components/ui/*` primitives, `@supabase/supabase-js`.

## Global Constraints

- Never edit Supabase migrations or the `Ticket`/`Communication` types — this feature does not touch the data model (spec: "Fuera de alcance").
- `Communications.tsx`, `Layout.tsx`, `App.tsx` must remain unchanged — verify with `git diff --stat` before the final commit.
- No new dependencies. Reuse `initials()`, `timeAgo()`, `ticketStatusMeta()`, `ticketCategoryMeta()`, `priorityMeta()` from `src/lib/format.ts` and `Badge`/`EmptyState`/`LoadingState` from `src/components/ui/`.
- Category cards and status filter tabs are removed from the render entirely, not just hidden with CSS (spec: avoid dead state).
- The reply thread must NOT call Supabase — it is local-only per the approved spec, and must visibly reset on page reload.
- Project has no test runner (`CLAUDE.md`: no test framework configured). Verification is `npm run typecheck`, `npm run lint`, and a manual browser check via the Playwright MCP tools against `npm run dev`, logged in as `admin@livo.com` / `livo1234` (the seeded-data demo account — the empty account has no tickets to inspect).

---

### Task 1: Master-detail skeleton (list panel + detail header, no chat thread yet)

**Files:**
- Modify: `src/pages/Tickets.tsx` (full rewrite of the file's contents)

**Interfaces:**
- Consumes: `Ticket`, `Unit` from `@/lib/types`; `supabase`, `COMPLEX_ID` from `@/lib/supabase`; `ticketStatusMeta`, `ticketCategoryMeta`, `priorityMeta`, `timeAgo`, `initials` from `@/lib/format`; `Badge` from `@/components/ui/Badge`; `LoadingState`, `EmptyState` from `@/components/ui/Feedback`.
- Produces: `Tickets()` component (default export stays a named export `Tickets`, same as today — `App.tsx` imports `{ Tickets }` and must keep working unmodified). Internal type `TicketWithUnit = Ticket & { unit: Unit }` and constant `STATUS_OPTIONS` are used by Task 2 — keep those exact names.

- [ ] **Step 1: Replace the full contents of `src/pages/Tickets.tsx`**

```tsx
import { useEffect, useState, useCallback } from 'react';
import { MessageSquare, Search, ChevronLeft } from 'lucide-react';
import { supabase, COMPLEX_ID } from '@/lib/supabase';
import type { Ticket, Unit } from '@/lib/types';
import { ticketStatusMeta, ticketCategoryMeta, priorityMeta, timeAgo, initials } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { LoadingState, EmptyState } from '@/components/ui/Feedback';

type TicketWithUnit = Ticket & { unit: Unit };

const STATUS_OPTIONS = ['new', 'in_progress', 'resolved', 'closed'] as const;

export function Tickets() {
  const [loading, setLoading] = useState(true);
  const [tickets, setTickets] = useState<TicketWithUnit[]>([]);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('tickets')
      .select('*, unit:units(*)')
      .eq('complex_id', COMPLEX_ID)
      .order('created_at', { ascending: false });
    setTickets(data as unknown as TicketWithUnit[] || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function updateStatus(ticketId: string, status: string) {
    await supabase.from('tickets').update({ status }).eq('id', ticketId);
    setTickets((prev) => prev.map((t) => t.id === ticketId ? { ...t, status: status as Ticket['status'] } : t));
  }

  const filtered = tickets.filter((t) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return t.subject.toLowerCase().includes(q) || t.description?.toLowerCase().includes(q);
  });

  const selected = tickets.find((t) => t.id === selectedId) || null;

  if (loading) return <LoadingState label="Cargando PQRS..." />;

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-ink-900">Bandeja PQRS</h1>
        <p className="text-sm text-ink-500 mt-0.5">Quejas, Preguntas, Reclamos y Sugerencias</p>
      </div>

      <div className="card overflow-hidden flex" style={{ height: '640px' }}>
        {/* List panel */}
        <div className={`w-full lg:w-96 shrink-0 border-r border-ink-100 flex-col ${selected ? 'hidden lg:flex' : 'flex'}`}>
          <div className="p-4 border-b border-ink-100 shrink-0">
            <h2 className="text-sm font-bold text-ink-900 mb-3">Solicitudes {filtered.length}</h2>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-400" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar solicitudes..." className="input pl-9 text-sm" />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto scrollbar-thin">
            {filtered.length === 0 ? (
              <EmptyState icon={<MessageSquare className="w-7 h-7" />} title="Sin PQRS" description="No hay solicitudes que coincidan" />
            ) : (
              filtered.map((t) => {
                const sMeta = ticketStatusMeta(t.status);
                const active = t.id === selectedId;
                return (
                  <button
                    key={t.id}
                    onClick={() => setSelectedId(t.id)}
                    className={`w-full flex items-start gap-3 p-4 text-left border-b border-ink-50 transition-colors ${active ? 'bg-brand-50' : 'hover:bg-ink-50'}`}
                  >
                    <div className="w-10 h-10 rounded-full bg-ink-100 flex items-center justify-center text-xs font-bold text-ink-600 shrink-0">
                      {initials(t.submitted_by) || '??'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-ink-900 truncate">{t.submitted_by}</p>
                        <span className="text-[10px] text-ink-400 shrink-0">{timeAgo(t.created_at)}</span>
                      </div>
                      <p className="text-xs text-ink-500 truncate">{t.unit ? `Apt ${t.unit.internal_id}` : 'Sin unidad'} · {t.subject}</p>
                    </div>
                    <Badge color={sMeta.color as 'success' | 'warning' | 'danger' | 'accent' | 'ink'} dot dotColor={sMeta.dot} className="shrink-0">{sMeta.label}</Badge>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Detail panel */}
        <div className={`flex-1 min-w-0 flex-col ${selected ? 'flex' : 'hidden lg:flex'}`}>
          {!selected ? (
            <div className="flex-1 flex items-center justify-center">
              <EmptyState icon={<MessageSquare className="w-7 h-7" />} title="Selecciona una solicitud" description="Elige una conversación de la lista para ver los detalles" />
            </div>
          ) : (
            <>
              <div className="p-4 border-b border-ink-100 shrink-0 flex items-start gap-3">
                <button onClick={() => setSelectedId(null)} className="lg:hidden text-ink-400 hover:text-ink-700 mt-0.5">
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-ink-900">{selected.subject}</p>
                  <p className="text-xs text-ink-400 mt-0.5">{selected.submitted_by} · {selected.unit ? `Apt ${selected.unit.internal_id}` : 'Sin unidad'} · {timeAgo(selected.created_at)}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <Badge color="ink">{ticketCategoryMeta(selected.category).label}</Badge>
                    <Badge color={priorityMeta(selected.priority).color as 'success' | 'warning' | 'danger' | 'accent' | 'ink'}>{priorityMeta(selected.priority).label}</Badge>
                  </div>
                </div>
                <select
                  value={selected.status}
                  onChange={(e) => updateStatus(selected.id, e.target.value)}
                  className="input py-1.5 text-xs w-auto shrink-0"
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>{ticketStatusMeta(s).label}</option>
                  ))}
                </select>
              </div>

              <div className="flex-1 overflow-y-auto scrollbar-thin p-4 bg-ink-50/50">
                <p className="text-xs text-ink-400 italic">Hilo de conversación pendiente (Task 2).</p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Typecheck and lint**

Run: `npm run typecheck && npm run lint`
Expected: both exit 0, no errors (in particular no "unused variable" errors — the old `categoryIcons`, `Modal`, `Button`, `Clock`, `ChevronRight` etc. are gone from imports along with the code that used them).

- [ ] **Step 3: Manual browser check**

Start the dev server in the background: `npm run dev` (default `http://localhost:5173`).

Using the Playwright MCP tools: navigate to the dev server URL, log in with `admin@livo.com` / `livo1234` if the login screen appears, then click "PQRS" in the sidebar. Verify:
- Left panel shows "Solicitudes N" with a search box and a list of tickets (avatar initials, name, unit, time, status badge) — no category cards, no status filter tabs.
- Clicking a ticket shows the detail panel on the right: subject, submitter/unit/time, category + priority badges, and a status `<select>` in the top-right that changes the badge in the list when changed.
- Reload the page: the status change from the previous step persisted (still shows the new status).
- Resize the viewport to a narrow mobile width (e.g. 390px): only the list is visible; selecting a ticket replaces it with the detail panel, and the back chevron in the detail header returns to the list.

Take a screenshot of the desktop view and the mobile view for the record.

- [ ] **Step 4: Commit**

```bash
git add src/pages/Tickets.tsx
git commit -m "$(cat <<'EOF'
Rework PQRS page into a master-detail inbox layout

Replaces the category-card grid, status filter tabs, and detail modal in
Tickets.tsx with a two-column list + detail panel (chat thread lands in a
follow-up commit). Category/priority are still shown as badges in the
detail panel; status changes still persist to Supabase via updateStatus.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 2: Chat thread + local-only reply input

**Files:**
- Modify: `src/pages/Tickets.tsx`

**Interfaces:**
- Consumes: `TicketWithUnit`, `selected`, `selectedId` state from Task 1 (unchanged names/types).
- Produces: none consumed by later tasks — this completes the component's behavior. `Reply` type and `replies`/`replyDraft` state are internal to this file.

- [ ] **Step 1: Add the `Send` icon import**

Edit the lucide-react import line:

```tsx
import { MessageSquare, Search, ChevronLeft, Send } from 'lucide-react';
```

- [ ] **Step 2: Add a `Reply` type and reply-related state**

Right after the `type TicketWithUnit = ...` line, add:

```tsx
interface Reply {
  text: string;
  time: string;
}
```

Inside `Tickets()`, right after `const [selectedId, setSelectedId] = useState<string | null>(null);`, add:

```tsx
  const [replies, setReplies] = useState<Record<string, Reply[]>>({});
  const [replyDraft, setReplyDraft] = useState('');
```

- [ ] **Step 3: Add a `sendReply` function**

Right after the `updateStatus` function, add:

```tsx
  function sendReply(ticketId: string) {
    if (!replyDraft.trim()) return;
    const now = new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    setReplies((prev) => ({
      ...prev,
      [ticketId]: [...(prev[ticketId] || []), { text: replyDraft, time: now }],
    }));
    setReplyDraft('');
  }
```

- [ ] **Step 4: Replace the placeholder chat area with the real thread + reply input**

Replace this block (from Task 1):

```tsx
              <div className="flex-1 overflow-y-auto scrollbar-thin p-4 bg-ink-50/50">
                <p className="text-xs text-ink-400 italic">Hilo de conversación pendiente (Task 2).</p>
              </div>
```

with:

```tsx
              <div className="flex-1 overflow-y-auto scrollbar-thin p-4 space-y-3 bg-ink-50/50">
                <div className="flex justify-start">
                  <div className="max-w-[80%] rounded-2xl rounded-bl-md px-3.5 py-2.5 bg-white shadow-sm">
                    <p className="text-sm text-ink-800 whitespace-pre-wrap">{selected.description}</p>
                    <p className="text-[10px] text-ink-400 text-right mt-1">{timeAgo(selected.created_at)}</p>
                  </div>
                </div>
                {(replies[selected.id] || []).map((r, i) => (
                  <div key={i} className="flex justify-end">
                    <div className="max-w-[80%] rounded-2xl rounded-br-md px-3.5 py-2.5 bg-brand-600 text-white shadow-sm">
                      <p className="text-sm whitespace-pre-wrap">{r.text}</p>
                      <p className="text-[10px] text-white/70 text-right mt-1">{r.time}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-3 border-t border-ink-100 shrink-0 flex items-center gap-2">
                <input
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && sendReply(selected.id)}
                  placeholder="Escribe tu respuesta..."
                  className="flex-1 px-3.5 py-2.5 rounded-full bg-ink-50 border border-ink-200 text-sm outline-none focus:border-brand-500"
                />
                <button
                  onClick={() => sendReply(selected.id)}
                  disabled={!replyDraft.trim()}
                  className="w-10 h-10 rounded-full bg-brand-600 text-white flex items-center justify-center hover:bg-brand-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
```

- [ ] **Step 5: Typecheck and lint**

Run: `npm run typecheck && npm run lint`
Expected: both exit 0.

- [ ] **Step 6: Manual browser check**

With `npm run dev` running (reuse from Task 1 or restart), using the Playwright MCP tools:
- Open a ticket. Confirm its `description` renders as the first (left, white) bubble.
- Type a reply and press the send button (and separately, on another ticket, press Enter). Confirm the reply appears as a right-aligned green bubble, and the input clears.
- Switch to a different ticket and back — confirm the reply is still there (it's kept in component state, not lost on re-selection).
- Reload the page — confirm the reply is gone (expected: local-only, not persisted) and the original description bubble is unaffected.
- Confirm the send button is disabled (visibly dimmed, not clickable) when the input is empty.

- [ ] **Step 7: Commit**

```bash
git add src/pages/Tickets.tsx
git commit -m "$(cat <<'EOF'
Add chat thread and local-only reply input to PQRS detail panel

Ticket description renders as the first message bubble; admin replies
append as bubbles in component state only (no Supabase write, no schema
change), matching the UI-first phase documented in CLAUDE.md.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 3: Full verification pass against the spec's acceptance criteria

**Files:**
- None expected to change, unless verification surfaces a bug — in that case, fix it in `src/pages/Tickets.tsx` as part of this task.

**Interfaces:**
- Consumes: the finished `Tickets()` component from Tasks 1–2.
- Produces: nothing further downstream — this is the final task.

- [ ] **Step 1: Confirm out-of-scope files are untouched**

Run: `git diff --stat main...HEAD` (or `git diff --stat` against the commit before Task 1 if not on a fresh branch)
Expected: only `src/pages/Tickets.tsx` and the two files under `docs/superpowers/` appear. If `src/components/Layout.tsx`, `src/App.tsx`, or `src/pages/Communications.tsx` show up, stop and investigate — the spec requires them unchanged.

- [ ] **Step 2: Full typecheck, lint, and build**

Run: `npm run typecheck && npm run lint && npm run build`
Expected: all three exit 0. The build step catches issues typecheck/lint might miss (e.g. dead imports Vite tree-shakes differently).

- [ ] **Step 3: Walk every acceptance criterion from the spec**

With `npm run dev` running, using the Playwright MCP tools and logged in as `admin@livo.com` / `livo1234`, go through each line of the "Criterios de aceptación" section in `docs/superpowers/specs/2026-07-30-pqrs-chat-master-detail-design.md` one by one and confirm it holds:
- No category cards, no status tabs.
- List (avatar/name/unit/time/badge) + detail (thread) on selection.
- Search box filters the list by subject/description.
- Status dropdown change updates the list badge and survives a reload.
- Reply bubble appears on send, disappears on reload.
- Mobile width doesn't overlap list and detail; back button works.

- [ ] **Step 4: If any criterion failed in Step 3, fix it and re-verify**

Make the minimal fix in `src/pages/Tickets.tsx`, re-run Step 2, and re-check only the previously-failing criterion from Step 3.

- [ ] **Step 5: Commit (only if Step 4 produced changes)**

```bash
git add src/pages/Tickets.tsx
git commit -m "$(cat <<'EOF'
Fix issues found in PQRS master-detail acceptance walkthrough

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

If Step 3 found no issues, skip this commit — there's nothing to commit.
