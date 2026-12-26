import { normalizePlatform } from "@/lib/platforms";
import { entryDate, type EntryDay } from "@/lib/dates";
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './use-auth';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { track } from '@/lib/track';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { t } from '@/lib/i18n';
import { outbox, newIds, isNetworkError, isDuplicate, type OutboxEntry } from '@/lib/outbox';

// ====== OFFLINE SAVING ======
// Send one income/expense entry. Rows carry fixed ids, so a retry after a dropped
// connection hits "duplicate key" instead of creating a second row.
async function sendEntry(e: OutboxEntry) {
  const p = e.payload as Record<string, any>;
  const table = e.kind === 'income' ? 'income_logs' : 'expenses';
  const row = e.kind === 'income'
    ? { id: e.id, user_id: e.userId, date: e.date, amount: p.amount, source: p.source, payment_type: p.payment_type, platform: normalizePlatform(p.platform) }
    : { id: e.id, user_id: e.userId, date: e.date, amount: p.amount, category: p.category, note: p.note };
  const { error } = await (supabase as any).from(table).insert(row);
  if (error && !isDuplicate(error)) throw error;
  const { error: txErr } = await supabase.from('transactions').insert({
    id: e.txId, user_id: e.userId, date: e.date, type: e.kind, amount: p.amount,
    description: e.kind === 'income' ? `Income from ${p.source}${normalizePlatform(p.platform) ? ` (${normalizePlatform(p.platform)})` : ''}` : (p.note || p.category),
  });
  if (txErr && !isDuplicate(txErr)) throw txErr;
}

function trackEntry(e: OutboxEntry, offline: boolean) {
  const p = e.payload as Record<string, any>;
  if (e.kind === 'income') track('income_logged', { via: e.via, payment_type: p.payment_type, ...(offline ? { offline: true } : {}) });
  else track('expense_logged', { via: e.via, category: p.category, ...(offline ? { offline: true } : {}) });
}

// Save now, or keep on the phone when there is no internet. Returns whether it was queued.
async function saveOrQueue(e: OutboxEntry): Promise<{ queued: boolean }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { outbox.add(e); return { queued: true }; }
  try {
    await sendEntry(e);
    return { queued: false };
  } catch (err) {
    if (isNetworkError(err)) { outbox.add(e); return { queued: true }; }
    throw err;
  }
}

let flushing = false;
async function flushOutbox(userId: string): Promise<{ sent: number; refused: number }> {
  if (flushing || (typeof navigator !== 'undefined' && navigator.onLine === false)) return { sent: 0, refused: 0 };
  flushing = true;
  let sent = 0;
  let refused = 0;
  try {
    for (const e of outbox.forUser(userId)) {
      try {
        await sendEntry(e);
        outbox.remove(e.id);
        trackEntry(e, true);
        sent++;
      } catch (err) {
        if (isNetworkError(err)) break; // still offline: try again later
        // The server refused this entry for good (e.g. too old, invalid): drop it so it doesn't
        // block the rest, and tell the user (no silent failures for money entries).
        outbox.remove(e.id);
        refused++;
      }
    }
  } finally {
    flushing = false;
  }
  return { sent, refused };
}

/** Mount once on signed-in screens: sends saved-offline entries when the connection returns. */
export function useOutboxSync() {
  const { user } = useAuth();
  const qc = useQueryClient();
  useEffect(() => {
    if (!user) return;
    const run = async () => {
      if (!outbox.forUser(user.id).length) return;
      const { sent, refused } = await flushOutbox(user.id);
      if (refused > 0) toast.error(t('off.refused').replace('{n}', String(refused)));
      if (sent > 0) {
        toast.success(t('off.synced'));
        qc.invalidateQueries({ queryKey: ['income'] });
        qc.invalidateQueries({ queryKey: ['expenses'] });
        qc.invalidateQueries({ queryKey: ['transactions'] });
        qc.invalidateQueries({ queryKey: ['coins'] });
      }
    };
    run();
    window.addEventListener('online', run);
    const timer = window.setInterval(run, 60_000);
    return () => { window.removeEventListener('online', run); window.clearInterval(timer); };
  }, [user, qc]);
}

function pendingRows(userId: string | undefined, kind: 'income' | 'expense') {
  return outbox.forUser(userId, kind).map((e) => ({
    ...(e.payload as Record<string, any>),
    id: e.id, user_id: e.userId, date: e.date, created_at: e.createdAt, pending: true,
  }));
}

/**
 * `isSuccess` here means "the person's records have arrived", even if a later refresh failed.
 * Before that, `fallback` (entries still waiting on this phone) is all there is to show.
 */
function arrived<Q extends { data: any }>(q: Q, fallback: any[] = []): Q {
  if (q.data !== undefined) return { ...q, isSuccess: true };
  return { ...q, isSuccess: false, data: fallback.length ? fallback : undefined };
}

/** What to tell the user when saving failed: plain words for "no internet", else the server's reason. */
export const saveError = (err: any): string => (isNetworkError(err) ? t('load.notSaved') : err?.message || t('err.title'));

// ====== PROFILE ======
export function useProfile() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['profile', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', user!.id)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });
}

export function useUpdateProfile() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (updates: Record<string, unknown>) => {
      const { error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('user_id', user!.id);
      if (error) throw error;
    },
    onSuccess: (_d, updates) => {
      // Update the cached profile right away so screens that open next (the dashboard)
      // see the new name instead of the old empty one, then refetch to be sure.
      qc.setQueryData(['profile', user?.id], (old: Record<string, unknown> | undefined) => (old ? { ...old, ...updates } : old));
      return qc.invalidateQueries({ queryKey: ['profile'] });
    },
  });
}

// ====== INCOME ======
export function useIncomeLogs() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return arrived(useQuery({
    queryKey: ['income', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('income_logs')
        .select('*')
        .eq('user_id', user!.id)
        .order('date', { ascending: false });
      // Offline: keep showing what we had (plus pending entries). With nothing earlier to show,
      // fail, so the screen says "no internet" instead of "no data".
      if (error) { const had = qc.getQueryData<any[]>(['income', user?.id]); if (had && isNetworkError(error)) return had; throw error; }
      return data;
    },
    // Show entries saved offline (not yet sent) at the top, marked pending.
    select: (rows: any[]) => [...pendingRows(user?.id, 'income'), ...rows.filter((r) => !outbox.forUser(user?.id).some((e) => e.id === r.id))],
    enabled: !!user,
  }), pendingRows(user?.id, 'income'));
}

export function useAddIncome() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (log: { amount: number; source: string; payment_type: string; platform?: string | null; via?: 'tap' | 'voice' | 'text' | 'photo'; day?: EntryDay }) => {
      const entry: OutboxEntry = {
        ...newIds(), kind: 'income', userId: user!.id, date: entryDate(log.day), createdAt: new Date().toISOString(),
        via: log.via ?? 'tap', payload: { amount: log.amount, source: log.source, payment_type: log.payment_type, platform: normalizePlatform(log.platform) },
      };
      const res = await saveOrQueue(entry);
      return { ...res, entry };
    },
    onSuccess: (res) => {
      if (res.queued) toast.info(t('off.queued'));
      else trackEntry(res.entry, false);
      qc.invalidateQueries({ queryKey: ['income'] });
      qc.invalidateQueries({ queryKey: ['transactions'] });
      qc.invalidateQueries({ queryKey: ['coins'] });
    },
  });
}

// ====== SAVINGS ======
export function useSavingsGoals() {
  const { user } = useAuth();
  return arrived(useQuery({
    queryKey: ['savings', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('savings_goals')
        .select('*')
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  }));
}

export function useAddSavingsGoal() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (goal: { name: string; target_amount: number; auto_save_amount: number; category: string }) => {
      const { error } = await supabase.from('savings_goals').insert({ ...goal, user_id: user!.id });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['savings'] }),
  });
}

export function useAddToSavings() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ goalId, amount, txId }: { goalId: string; amount: number; goalName?: string; txId: string }) => {
      // One atomic server step (add_to_savings). The caller keeps the same txId until the deposit
      // succeeds, so trying again after a dropped connection can never save it twice.
      const { error } = await (supabase as any).rpc('add_to_savings', { p_goal_id: goalId, p_amount: amount, p_tx_id: txId });
      if (error) throw error;
    },
    onSuccess: () => {
      track('savings_deposit');
      qc.invalidateQueries({ queryKey: ['savings'] });
      qc.invalidateQueries({ queryKey: ['transactions'] });
    },
  });
}

// ====== LOANS ======
export function useLoans() {
  const { user } = useAuth();
  return arrived(useQuery({
    queryKey: ['loans', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('loans')
        .select('*')
        .eq('user_id', user!.id)
        .order('applied_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  }));
}

export function useAddLoan() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (loan: { amount: number; duration: number; interest_rate: number }) => {
      const { error } = await supabase.from('loans').insert({ ...loan, user_id: user!.id });
      if (error) throw error;
      await supabase.from('transactions').insert({
        user_id: user!.id, type: 'loan', amount: loan.amount,
        description: `Loan applied - ₹${loan.amount} for ${loan.duration} days`, status: 'pending',
      });
    },
    onSuccess: () => {
      track('loan_requested');
      qc.invalidateQueries({ queryKey: ['loans'] });
      qc.invalidateQueries({ queryKey: ['transactions'] });
    },
  });
}

// ====== LOAN LEDGER & REPAYMENTS ======
export function useLoanLedger(loanId: string | null) {
  return useQuery({
    queryKey: ['loan_ledger', loanId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('loan_ledger')
        .select('*')
        .eq('loan_id', loanId!)
        .order('seq' as any, { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!loanId,
  });
}

export function useRepayLoan() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ loanId, amount, referenceId }: { loanId: string; amount: number; referenceId?: string }) => {
      // The server records the repayment in the ledger and updates the loan's
      // repaid amount and status itself; the app no longer writes those fields.
      const { data, error } = await supabase.rpc('repay_loan' as any, {
        _loan_id: loanId,
        _amount_paise: Math.round(amount * 100),
        _reference_id: referenceId ?? null,
      });
      if (error) throw error;
      await supabase.from('transactions').insert({
        user_id: user!.id, type: 'loan', amount, description: `Loan repayment ₹${amount}`, status: 'completed',
      });
      return data;
    },
    onSuccess: (_res, vars) => {
      qc.invalidateQueries({ queryKey: ['loans'] });
      qc.invalidateQueries({ queryKey: ['loan_ledger', vars.loanId] });
      qc.invalidateQueries({ queryKey: ['transactions'] });
    },
  });
}

// ====== UPI MANDATES ======
export function useUpiMandate(loanId: string | null) {
  return useQuery({
    queryKey: ['upi_mandate', loanId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('upi_mandates')
        .select('*')
        .eq('loan_id', loanId!)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!loanId,
  });
}

export function useCreateMandate() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (m: { loanId: string; vpa: string; maxAmount: number; validUntil?: string }) => {
      const { error } = await supabase.from('upi_mandates').insert({
        user_id: user!.id,
        loan_id: m.loanId,
        vpa: m.vpa.trim().toLowerCase(),
        max_amount_paise: Math.round(m.maxAmount * 100),
        frequency: 'as_presented',
        status: 'active',
        valid_until: m.validUntil ?? null,
      });
      if (error) throw error;
      await supabase.rpc('log_audit_event', {
        _action: 'mandate.created',
        _entity_type: 'loan',
        _entity_id: m.loanId,
        _metadata: { vpa_masked: m.vpa.replace(/(.{2}).+(@.+)/, '$1***$2'), max_amount: m.maxAmount },
      });
    },
    onSuccess: (_r, v) => qc.invalidateQueries({ queryKey: ['upi_mandate', v.loanId] }),
  });
}

export function useRevokeMandate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ mandateId, loanId }: { mandateId: string; loanId: string }) => {
      const { error } = await supabase.from('upi_mandates').update({ status: 'revoked' }).eq('id', mandateId);
      if (error) throw error;
      await supabase.rpc('log_audit_event', {
        _action: 'mandate.revoked', _entity_type: 'loan', _entity_id: loanId, _metadata: {},
      });
    },
    onSuccess: (_r, v) => qc.invalidateQueries({ queryKey: ['upi_mandate', v.loanId] }),
  });
}

// ====== TRANSACTIONS ======
export function useTransactions() {
  const { user } = useAuth();
  return arrived(useQuery({
    queryKey: ['transactions', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .eq('user_id', user!.id)
        .order('date', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  }));
}

// ====== EXPENSES ======
export function useExpenses() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return arrived(useQuery({
    queryKey: ['expenses', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('expenses')
        .select('*')
        .eq('user_id', user!.id)
        .order('date', { ascending: false });
      // Offline: keep showing what we had (plus pending entries). With nothing earlier to show,
      // fail, so the screen says "no internet" instead of "no data".
      if (error) { const had = qc.getQueryData<any[]>(['expenses', user?.id]); if (had && isNetworkError(error)) return had; throw error; }
      return data;
    },
    select: (rows: any[]) => [...pendingRows(user?.id, 'expense'), ...rows.filter((r) => !outbox.forUser(user?.id).some((e) => e.id === r.id))],
    enabled: !!user,
  }), pendingRows(user?.id, 'expense'));
}

export function useAddExpense() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ via, day, ...exp }: { amount: number; category: string; note: string; via?: 'tap' | 'voice' | 'text' | 'photo'; day?: EntryDay }) => {
      const entry: OutboxEntry = {
        ...newIds(), kind: 'expense', userId: user!.id, date: entryDate(day), createdAt: new Date().toISOString(),
        via: via ?? 'tap', payload: { amount: exp.amount, category: exp.category, note: exp.note },
      };
      const res = await saveOrQueue(entry);
      return { ...res, entry };
    },
    onSuccess: (res) => {
      if (res.queued) toast.info(t('off.queued'));
      else trackEntry(res.entry, false);
      qc.invalidateQueries({ queryKey: ['expenses'] });
      qc.invalidateQueries({ queryKey: ['transactions'] });
    },
  });
}

// ====== GOLD ======
export function useGoldInvestments() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['gold', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('gold_investments').select('*').eq('user_id', user!.id).order('date', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });
}

export function useAddGold() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (inv: { amount_inr: number; gold_grams: number; price_per_gram: number }) => {
      const { error } = await supabase.from('gold_investments').insert({ ...inv, user_id: user!.id });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['gold'] }),
  });
}

// ====== INSURANCE ======
export function useInsurancePolicies() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['insurance', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('insurance_policies').select('*').eq('user_id', user!.id).order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });
}

export function useAddInsurance() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: { type: string; daily_premium: number; coverage_amount: number; end_date: string }) => {
      const { error } = await supabase.from('insurance_policies').insert({ ...p, user_id: user!.id });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['insurance'] }),
  });
}

// ====== BNPL ======
export function useBnplOrders() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['bnpl', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('bnpl_orders').select('*').eq('user_id', user!.id).order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });
}

export function useAddBnpl() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (o: { category: string; amount: number; daily_repayment: number; duration_days: number }) => {
      const { error } = await supabase.from('bnpl_orders').insert({ ...o, user_id: user!.id });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bnpl'] }),
  });
}

// ====== REWARDS ======
export function useRewards() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['rewards', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('rewards').select('*').eq('user_id', user!.id).order('date', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });
}

export function useAddReward() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (r: { coins: number; reason: string }) => {
      const { error } = await supabase.from('rewards').insert({ ...r, user_id: user!.id });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rewards'] }),
  });
}

// ====== BILL PAYMENTS ======
export function useBillPayments() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['bills', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('bill_payments').select('*').eq('user_id', user!.id).order('date', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });
}

export function useAddBill() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (b: { type: string; provider: string; amount: number }) => {
      const { error } = await supabase.from('bill_payments').insert({ ...b, user_id: user!.id });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bills'] }),
  });
}

// ====== GROUP SAVINGS ======
export function useGroupSavings() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['groups', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('group_savings').select('*').eq('user_id', user!.id).order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });
}

export function useAddGroup() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (g: { name: string; members: number; monthly_contribution: number; total_rounds: number }) => {
      const { error } = await supabase.from('group_savings').insert({ ...g, total_pool: g.monthly_contribution * g.members, user_id: user!.id });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['groups'] }),
  });
}

// ====== NOTIFICATIONS ======
export function useNotifications() {
  const { user } = useAuth();
  return arrived(useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('notifications').select('*').eq('user_id', user!.id).order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  }));
}

export function useMarkNotificationsRead() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('notifications').update({ read: true }).eq('user_id', user!.id).eq('read', false);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
}

export function useMarkOneNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('notifications').update({ read: true }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
}

export function useDeleteNotification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('notifications').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
}

// ====== SUPPORT / GRIEVANCE TICKETS ======
export function useSupportTickets() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['support_tickets', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('support_tickets')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!user,
  });
}

export function useCreateTicket() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (t: { category: string; subject: string; description: string; reference_id?: string | null }) => {
      const { data, error } = await supabase
        .from('support_tickets')
        .insert({ ...t, user_id: user!.id })
        .select()
        .single();
      if (error) throw error;
      await supabase.rpc('log_audit_event', {
        _action: 'grievance.created',
        _entity_type: 'support_ticket',
        _entity_id: data.id,
        _metadata: { category: t.category },
      });
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['support_tickets'] }),
  });
}

// ====== TRASH (income / expense entries; 30 days; owner only) ======
// Entries are moved out of income_logs / expenses by the server function trash_entry(), so
// every total, chart, the Score and Coins skip them. restore_entry() moves them back.
export type TrashRow = { id: string; kind: 'income' | 'expense'; entry_id: string; entry: any; trashed_at: string; purge_after: string };

export function useTrash() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['trash', user?.id],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('trash')
        .select('id, kind, entry_id, entry, trashed_at, purge_after')
        .eq('user_id', user!.id)
        .order('trashed_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as TrashRow[];
    },
    enabled: !!user,
  });
}

function refreshAfterTrash(qc: ReturnType<typeof useQueryClient>) {
  for (const k of ['income', 'expenses', 'transactions', 'trash', 'coins']) qc.invalidateQueries({ queryKey: [k] });
}

/** Move an entry to Trash. An entry still waiting to be sent (offline) is simply cancelled. */
export function useTrashEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ kind, id, pending }: { kind: 'income' | 'expense'; id: string; pending?: boolean }) => {
      if (pending) { outbox.remove(id); return { status: 'cancelled' as const }; }
      const { data, error } = await (supabase as any).rpc('trash_entry', { _kind: kind, _id: id });
      if (error) throw error;
      return data as { status: 'trashed' | 'already'; trash_id?: string };
    },
    onSuccess: (res, vars) => {
      track('entry_trashed', { kind: vars.kind, pending: !!vars.pending });
      refreshAfterTrash(qc);
      return res;
    },
  });
}

export function useRestoreEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (trashId: string) => {
      const { data, error } = await (supabase as any).rpc('restore_entry', { _trash_id: trashId });
      if (error) throw error;
      return data as { status: 'restored' | 'gone'; kind?: string };
    },
    onSuccess: () => {
      track('entry_restored');
      refreshAfterTrash(qc);
    },
  });
}
