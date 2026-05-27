import React, { useState, useEffect, useMemo } from "react";
import {
  Plus, X, Trash2, Users, Receipt, TrendingUp, ArrowRight,
  Calendar, MapPin, DollarSign, Download, CreditCard,
  Settings, Check, ChevronLeft, ChevronRight
} from "lucide-react";
import { supabase, getOrCreateTrip } from "./supabase";

export default function GreeceTripPlanner() {
  const [tab, setTab] = useState("expenses");
  const [trip, setTrip] = useState(null);
  const [friends, setFriends] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [activities, setActivities] = useState([]);
  const [me, setMe] = useState(null); // friend id
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // ─── Init: load trip + everything ───
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const t = await getOrCreateTrip("Greece 2026");
        if (!t) throw new Error("Couldn't connect to trip. Check your Supabase env vars.");
        if (!mounted) return;
        setTrip(t);

        // Load friends
        const { data: fs } = await supabase
          .from("friends").select("*")
          .eq("trip_id", t.id).order("created_at", { ascending: true });
        if (!mounted) return;

        // Seed first friend if empty
        if (!fs || fs.length === 0) {
          const { data: seed } = await supabase
            .from("friends").insert({ trip_id: t.id, name: "Kareem" }).select().single();
          if (seed) setFriends([seed]);
        } else {
          setFriends(fs);
        }

        // Load expenses
        const { data: ex } = await supabase
          .from("expenses").select("*")
          .eq("trip_id", t.id).order("created_at", { ascending: false });
        if (mounted) setExpenses(ex || []);

        // Load activities
        const { data: act } = await supabase
          .from("activities").select("*")
          .eq("trip_id", t.id).order("date", { ascending: true });
        if (mounted) setActivities(act || []);

        // Restore "me" from localStorage (it's a per-device thing)
        const savedMe = localStorage.getItem("greece:me");
        if (savedMe && mounted) setMe(savedMe);

        setLoading(false);
      } catch (e) {
        console.error(e);
        if (mounted) { setError(e.message); setLoading(false); }
      }
    })();
    return () => { mounted = false; };
  }, []);

  // ─── Realtime subscriptions ───
  useEffect(() => {
    if (!trip) return;
    const channel = supabase
      .channel(`trip-${trip.id}`)
      .on("postgres_changes",
        { event: "*", schema: "public", table: "friends", filter: `trip_id=eq.${trip.id}` },
        (payload) => {
          if (payload.eventType === "INSERT") setFriends(prev => [...prev, payload.new]);
          if (payload.eventType === "UPDATE") setFriends(prev => prev.map(f => f.id === payload.new.id ? payload.new : f));
          if (payload.eventType === "DELETE") setFriends(prev => prev.filter(f => f.id !== payload.old.id));
        })
      .on("postgres_changes",
        { event: "*", schema: "public", table: "expenses", filter: `trip_id=eq.${trip.id}` },
        (payload) => {
          if (payload.eventType === "INSERT") setExpenses(prev => [payload.new, ...prev]);
          if (payload.eventType === "UPDATE") setExpenses(prev => prev.map(e => e.id === payload.new.id ? payload.new : e));
          if (payload.eventType === "DELETE") setExpenses(prev => prev.filter(e => e.id !== payload.old.id));
        })
      .on("postgres_changes",
        { event: "*", schema: "public", table: "activities", filter: `trip_id=eq.${trip.id}` },
        (payload) => {
          if (payload.eventType === "INSERT") setActivities(prev => [...prev, payload.new]);
          if (payload.eventType === "UPDATE") setActivities(prev => prev.map(a => a.id === payload.new.id ? payload.new : a));
          if (payload.eventType === "DELETE") setActivities(prev => prev.filter(a => a.id !== payload.old.id));
        })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [trip]);

  // Persist "me" locally
  useEffect(() => {
    if (me) localStorage.setItem("greece:me", me);
  }, [me]);

  // Default "me" to first friend if not set
  useEffect(() => {
    if (!me && friends.length > 0) setMe(friends[0].id);
  }, [friends, me]);

  if (loading) return <LoadingScreen />;
  if (error) return <ErrorScreen message={error} />;

  return (
    <div style={styles.page}>
      <style>{globalCSS}</style>
      <div className="grain" />

      <div style={styles.container}>
        <Header tripName={trip?.name} />
        <TabBar tab={tab} setTab={setTab} />

        {tab === "expenses" && (
          <ExpensesView trip={trip} friends={friends} expenses={expenses} me={me} />
        )}
        {tab === "itinerary" && (
          <ItineraryView trip={trip} friends={friends} activities={activities} me={me} />
        )}
        {tab === "settings" && (
          <SettingsView me={me} setMe={setMe} friends={friends} />
        )}

        <footer style={styles.footer}>
          <span>καλό ταξίδι</span><span style={styles.footerDot}>·</span><span>safe travels</span>
        </footer>
      </div>
    </div>
  );
}

// ═══════════════════════ HEADER & NAV ═══════════════════════

function Header({ tripName }) {
  return (
    <header style={styles.header} className="fadeUp">
      <div style={styles.headerTop}>
        <div style={styles.kicker}>SUMMER ’26 · GROUP LEDGER</div>
        <div style={styles.dateline}>Athens · Naxos · Crete</div>
      </div>
      <h1 style={styles.title}>
        Splitting <em style={styles.titleEm}>Greece</em>
      </h1>
      <div style={styles.divider}>
        <span style={styles.dividerLine} />
        <span style={styles.dividerDot}>◆</span>
        <span style={styles.dividerLine} />
      </div>
    </header>
  );
}

function TabBar({ tab, setTab }) {
  const tabs = [
    { id: "expenses", label: "Expenses", icon: <Receipt size={14} /> },
    { id: "itinerary", label: "Itinerary", icon: <Calendar size={14} /> },
    { id: "settings", label: "Settings", icon: <Settings size={14} /> },
  ];
  return (
    <div style={styles.tabBar}>
      {tabs.map(t => (
        <button key={t.id} onClick={() => setTab(t.id)}
          style={{
            ...styles.tab,
            color: tab === t.id ? "#1B4965" : "#8a7a6a",
            borderBottom: tab === t.id ? "2px solid #C8553D" : "2px solid transparent",
          }}>
          {t.icon} {t.label}
        </button>
      ))}
    </div>
  );
}

function LoadingScreen() {
  return (
    <div style={{ ...styles.page, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <style>{globalCSS}</style>
      <div style={{ textAlign: "center" }}>
        <div style={{ fontFamily: "'Fraunces', serif", fontSize: 32, color: "#1B4965", fontStyle: "italic" }}>
          loading the trip…
        </div>
      </div>
    </div>
  );
}

function ErrorScreen({ message }) {
  return (
    <div style={{ ...styles.page, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <style>{globalCSS}</style>
      <div style={{ maxWidth: 500, textAlign: "center", background: "#fff", padding: 32, borderTop: "3px solid #C8553D" }}>
        <div style={{ fontFamily: "'Fraunces', serif", fontSize: 28, color: "#C8553D", marginBottom: 12 }}>
          Couldn't load
        </div>
        <div style={{ color: "#5a4a3a", fontSize: 14, lineHeight: 1.6 }}>{message}</div>
      </div>
    </div>
  );
}

// ═══════════════════════ EXPENSES VIEW ═══════════════════════

function ExpensesView({ trip, friends, expenses, me }) {
  const [newFriend, setNewFriend] = useState("");
  const [desc, setDesc] = useState("");
  const [amount, setAmount] = useState("");
  const [paidBy, setPaidBy] = useState("");
  const [category, setCategory] = useState("Food");
  const [splitWith, setSplitWith] = useState([]);
  const [payModal, setPayModal] = useState(null);

  const categories = ["Food", "Lodging", "Transport", "Activities", "Other"];
  const catColors = {
    Food: "#C8553D", Lodging: "#1B4965", Transport: "#E8A87C",
    Activities: "#5B7B7A", Other: "#9B5C5C",
  };

  const friendNames = friends.map(f => f.name);
  const meFriend = friends.find(f => f.id === me);

  useEffect(() => {
    if (friendNames.length && !friendNames.includes(paidBy)) setPaidBy(friendNames[0]);
    setSplitWith(prev => {
      const f = prev.filter(p => friendNames.includes(p));
      return f.length ? f : friendNames;
    });
  }, [friendNames.join(",")]);

  const addFriend = async () => {
    const n = newFriend.trim();
    if (!n || friendNames.includes(n) || !trip) return;
    setNewFriend("");
    await supabase.from("friends").insert({ trip_id: trip.id, name: n });
  };
  const removeFriend = async (id) => {
    await supabase.from("friends").delete().eq("id", id);
  };
  const addExpense = async () => {
    const amt = parseFloat(amount);
    if (!desc.trim() || !amt || amt <= 0 || !paidBy || splitWith.length === 0 || !trip) return;
    setDesc(""); setAmount("");
    await supabase.from("expenses").insert({
      trip_id: trip.id,
      description: desc.trim(),
      amount: amt,
      paid_by: paidBy,
      category,
      split_with: splitWith,
    });
  };
  const removeExpense = async (id) => {
    await supabase.from("expenses").delete().eq("id", id);
  };
  const toggleSplit = (n) =>
    setSplitWith(prev => prev.includes(n) ? prev.filter(p => p !== n) : [...prev, n]);

  const { total, byPerson, settlements, byCategory } = useMemo(() => {
    const total = expenses.reduce((s, e) => s + parseFloat(e.amount), 0);
    const bal = {};
    friendNames.forEach(f => bal[f] = 0);
    expenses.forEach(e => {
      const sw = Array.isArray(e.split_with) ? e.split_with : [];
      if (sw.length === 0) return;
      const share = parseFloat(e.amount) / sw.length;
      if (bal[e.paid_by] !== undefined) bal[e.paid_by] += parseFloat(e.amount);
      sw.forEach(p => { if (bal[p] !== undefined) bal[p] -= share; });
    });
    const debtors = Object.entries(bal).filter(([,v]) => v < -0.01).map(([n,v]) => ({ name: n, amt: -v }));
    const creditors = Object.entries(bal).filter(([,v]) => v > 0.01).map(([n,v]) => ({ name: n, amt: v }));
    const settlements = [];
    let i = 0, j = 0;
    while (i < debtors.length && j < creditors.length) {
      const pay = Math.min(debtors[i].amt, creditors[j].amt);
      settlements.push({ from: debtors[i].name, to: creditors[j].name, amount: pay });
      debtors[i].amt -= pay; creditors[j].amt -= pay;
      if (debtors[i].amt < 0.01) i++;
      if (creditors[j].amt < 0.01) j++;
    }
    const byCategory = {};
    categories.forEach(c => byCategory[c] = 0);
    expenses.forEach(e => { byCategory[e.category] = (byCategory[e.category] || 0) + parseFloat(e.amount); });
    return { total, byPerson: bal, settlements, byCategory };
  }, [expenses, friendNames.join(",")]);

  return (
    <>
      <section style={styles.summaryGrid} className="fadeUp">
        <SummaryCard label="Trip total" value={`$${total.toFixed(2)}`} accent="#1B4965" />
        <SummaryCard label="Travelers" value={friends.length} accent="#C8553D" />
        <SummaryCard label="Expenses logged" value={expenses.length} accent="#5B7B7A" />
        <SummaryCard label="Per person avg" value={friends.length ? `$${(total / friends.length).toFixed(2)}` : "—"} accent="#E8A87C" />
      </section>

      <div style={styles.twoCol}>
        <div style={styles.col}>
          <section style={styles.card} className="fadeUp">
            <SectionHead icon={<Users size={16} />} label="The Travelers" />
            <div style={styles.friendList}>
              {friends.map(f => (
                <div key={f.id} style={styles.friendChip} className="chip">
                  <Avatar name={f.name} size={22} />
                  <span>{f.name}{f.id === me && <span style={styles.youBadge}>you</span>}</span>
                  <button onClick={() => removeFriend(f.id)} style={styles.chipClose}>
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
            <div style={styles.inputRow}>
              <input value={newFriend} onChange={e => setNewFriend(e.target.value)}
                onKeyDown={e => e.key === "Enter" && addFriend()}
                placeholder="Add a friend…" style={styles.input} />
              <button onClick={addFriend} style={styles.btn} className="btn">
                <Plus size={14} /> Add
              </button>
            </div>
          </section>

          <section style={styles.card} className="fadeUp">
            <SectionHead icon={<Receipt size={16} />} label="Log an Expense" />
            <div style={styles.formGrid}>
              <input value={desc} onChange={e => setDesc(e.target.value)}
                placeholder="What was it? (e.g. dinner in Plaka)"
                style={{ ...styles.input, gridColumn: "1 / -1" }} />
              <input type="number" value={amount} onChange={e => setAmount(e.target.value)}
                placeholder="Amount ($)" style={styles.input} />
              <select value={category} onChange={e => setCategory(e.target.value)} style={styles.input}>
                {categories.map(c => <option key={c}>{c}</option>)}
              </select>
              <select value={paidBy} onChange={e => setPaidBy(e.target.value)}
                style={{ ...styles.input, gridColumn: "1 / -1" }}>
                <option value="">Paid by…</option>
                {friendNames.map(f => <option key={f}>{f}</option>)}
              </select>
            </div>
            <div style={styles.splitLabel}>Split between</div>
            <div style={styles.splitChips}>
              {friendNames.map(f => {
                const on = splitWith.includes(f);
                return (
                  <button key={f} onClick={() => toggleSplit(f)}
                    style={{
                      ...styles.splitChip,
                      background: on ? "#1B4965" : "transparent",
                      color: on ? "#FAF5EE" : "#1B4965",
                      borderColor: "#1B4965",
                    }} className="chip">
                    {f}
                  </button>
                );
              })}
            </div>
            <button onClick={addExpense}
              style={{ ...styles.btn, width: "100%", marginTop: 16, justifyContent: "center", padding: 12 }}
              className="btn">
              <Plus size={14} /> Add expense
            </button>
          </section>

          <section style={styles.card} className="fadeUp">
            <SectionHead icon={<TrendingUp size={16} />} label="The Ledger" />
            {expenses.length === 0 ? (
              <div style={styles.empty}>No expenses yet. Add one above to begin the tally.</div>
            ) : (
              <div style={styles.expenseList}>
                {expenses.map(e => (
                  <div key={e.id} style={styles.expenseRow} className="expense-row">
                    <div style={{ ...styles.catTag, background: catColors[e.category] }}>{e.category}</div>
                    <div style={styles.expenseMain}>
                      <div style={styles.expenseDesc}>{e.description}</div>
                      <div style={styles.expenseMeta}>
                        {e.paid_by} paid · split {(e.split_with || []).length} ways
                      </div>
                    </div>
                    <div style={styles.expenseAmt}>${parseFloat(e.amount).toFixed(2)}</div>
                    <button onClick={() => removeExpense(e.id)} style={styles.iconBtn}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside style={styles.col}>
          <section style={{ ...styles.card, background: "#1B4965", color: "#FAF5EE" }} className="fadeUp">
            <div style={{ ...styles.sectionHead, color: "#E8A87C", borderColor: "rgba(232,168,124,0.3)" }}>
              <span style={styles.sectionLabel}>WHO OWES WHOM</span>
            </div>
            {settlements.length === 0 ? (
              <div style={{ ...styles.empty, color: "rgba(250,245,238,0.6)" }}>
                All squared up. Or no expenses yet.
              </div>
            ) : (
              <div style={styles.settleList}>
                {settlements.map((s, i) => {
                  const toMe = meFriend && s.to === meFriend.name;
                  const recipient = friends.find(f => f.name === s.to);
                  return (
                    <div key={i} style={styles.settleBlock}>
                      <div style={styles.settleRow}>
                        <span style={styles.settleName}>{s.from}</span>
                        <ArrowRight size={14} style={{ color: "#E8A87C" }} />
                        <span style={styles.settleName}>{s.to}</span>
                        <span style={styles.settleAmt}>${s.amount.toFixed(2)}</span>
                      </div>
                      {(toMe || (meFriend && s.from === meFriend.name)) && recipient && (
                        <button onClick={() => setPayModal({
                          from: s.from, to: s.to, amount: s.amount, recipient
                        })}
                          style={styles.payBtn} className="pay-btn">
                          <CreditCard size={12} />
                          {toMe ? `Send ${s.from} a pay link` : `Pay ${s.to}`}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section style={styles.card} className="fadeUp">
            <SectionHead label="Balances" />
            {friends.length === 0 ? (
              <div style={styles.empty}>Add travelers to see balances.</div>
            ) : (
              <div style={styles.balanceList}>
                {friendNames.map(name => {
                  const b = byPerson[name] || 0;
                  const pos = b > 0.01, neg = b < -0.01;
                  return (
                    <div key={name} style={styles.balanceRow}>
                      <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <Avatar name={name} size={22} />
                        <span style={styles.balanceName}>{name}</span>
                      </span>
                      <span style={{ ...styles.balanceAmt, color: pos ? "#5B7B7A" : neg ? "#C8553D" : "#8a7a6a" }}>
                        {pos ? "+" : ""}${b.toFixed(2)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section style={styles.card} className="fadeUp">
            <SectionHead label="By Category" />
            {total === 0 ? <div style={styles.empty}>—</div> : (
              <div style={styles.catList}>
                {categories.filter(c => byCategory[c] > 0)
                  .sort((a,b) => byCategory[b] - byCategory[a])
                  .map(c => {
                    const pct = (byCategory[c] / total) * 100;
                    return (
                      <div key={c}>
                        <div style={styles.catRowTop}>
                          <span style={{ ...styles.catDot, background: catColors[c] }} />
                          <span style={styles.catName}>{c}</span>
                          <span style={styles.catAmt}>${byCategory[c].toFixed(2)}</span>
                        </div>
                        <div style={styles.barTrack}>
                          <div style={{ ...styles.barFill, width: `${pct}%`, background: catColors[c] }} />
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </section>
        </aside>
      </div>

      {payModal && (
        <PayModal {...payModal} onClose={() => setPayModal(null)} />
      )}
    </>
  );
}

// ═══════════════════════ ITINERARY VIEW ═══════════════════════

function ItineraryView({ trip, friends, activities, me }) {
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(blankActivity());

  function blankActivity() {
    return {
      title: "", date: new Date().toISOString().slice(0, 10),
      start_time: "10:00", end_time: "12:00",
      location: "", notes: "", cost: "", attendees: []
    };
  }

  const openNew = () => { setForm(blankActivity()); setEditId(null); setShowForm(true); };
  const openEdit = (a) => {
    setForm({
      title: a.title, date: a.date,
      start_time: a.start_time, end_time: a.end_time,
      location: a.location || "", notes: a.notes || "",
      cost: a.cost || "", attendees: a.attendees || []
    });
    setEditId(a.id); setShowForm(true);
  };
  const saveActivity = async () => {
    if (!form.title.trim() || !form.date || !form.start_time || !trip) return;
    const payload = {
      trip_id: trip.id,
      title: form.title.trim(),
      date: form.date,
      start_time: form.start_time,
      end_time: form.end_time,
      location: form.location || null,
      notes: form.notes || null,
      cost: form.cost ? parseFloat(form.cost) : 0,
      attendees: form.attendees || [],
    };
    if (editId) await supabase.from("activities").update(payload).eq("id", editId);
    else await supabase.from("activities").insert(payload);
    setShowForm(false); setEditId(null);
  };
  const deleteActivity = async (id) => {
    await supabase.from("activities").delete().eq("id", id);
  };
  const toggleAttending = async (activity, name) => {
    const att = activity.attendees || [];
    const next = att.includes(name) ? att.filter(n => n !== name) : [...att, name];
    await supabase.from("activities").update({ attendees: next }).eq("id", activity.id);
  };

  const grouped = useMemo(() => {
    const g = {};
    activities.forEach(a => { (g[a.date] = g[a.date] || []).push(a); });
    Object.keys(g).forEach(d => g[d].sort((a,b) => (a.start_time || "").localeCompare(b.start_time || "")));
    return g;
  }, [activities]);
  const sortedDates = Object.keys(grouped).sort();

  const [selectedDate, setSelectedDate] = useState(null);
  useEffect(() => {
    if (sortedDates.length && !selectedDate) setSelectedDate(sortedDates[0]);
    if (selectedDate && !sortedDates.includes(selectedDate)) setSelectedDate(sortedDates[0] || null);
  }, [sortedDates.join(",")]);
  const dateIdx = selectedDate ? sortedDates.indexOf(selectedDate) : -1;

  const friendNames = friends.map(f => f.name);

  return (
    <>
      <div style={styles.itinHeader} className="fadeUp">
        <div>
          <div style={styles.kicker}>DAILY AGENDA</div>
          <div style={{ ...styles.titleEm, fontFamily: "'Fraunces', serif", fontSize: 28, fontStyle: "italic", marginTop: 4 }}>
            Booked activities
          </div>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button onClick={() => downloadAllICS(activities)} disabled={activities.length === 0}
            style={{ ...styles.btnGhost, opacity: activities.length === 0 ? 0.4 : 1 }} className="btn-ghost">
            <Download size={14} /> Export all to calendar
          </button>
          <button onClick={openNew} style={styles.btn} className="btn">
            <Plus size={14} /> Add activity
          </button>
        </div>
      </div>

      {sortedDates.length > 0 && (
        <div style={styles.dateNav} className="fadeUp">
          <button onClick={() => setSelectedDate(sortedDates[Math.max(0, dateIdx - 1)])}
            disabled={dateIdx <= 0} style={styles.dateNavBtn}>
            <ChevronLeft size={16} />
          </button>
          <div style={styles.datePills}>
            {sortedDates.map(d => (
              <button key={d} onClick={() => setSelectedDate(d)}
                style={{
                  ...styles.datePill,
                  background: d === selectedDate ? "#1B4965" : "transparent",
                  color: d === selectedDate ? "#FAF5EE" : "#1B4965",
                }}>
                <div style={styles.datePillDay}>{formatDay(d)}</div>
                <div style={styles.datePillNum}>{formatDate(d)}</div>
              </button>
            ))}
          </div>
          <button onClick={() => setSelectedDate(sortedDates[Math.min(sortedDates.length - 1, dateIdx + 1)])}
            disabled={dateIdx >= sortedDates.length - 1} style={styles.dateNavBtn}>
            <ChevronRight size={16} />
          </button>
        </div>
      )}

      {activities.length === 0 ? (
        <div style={{ ...styles.card, textAlign: "center", padding: "60px 28px" }} className="fadeUp">
          <Calendar size={32} style={{ color: "#C8553D", marginBottom: 12 }} />
          <div style={{ fontFamily: "'Fraunces', serif", fontSize: 22, color: "#1B4965", marginBottom: 6 }}>
            No activities yet
          </div>
          <div style={{ color: "#8a7a6a", fontSize: 14 }}>
            Add your first booking to start the itinerary.
          </div>
        </div>
      ) : (
        selectedDate && grouped[selectedDate] && (
          <section style={styles.dayPanel} className="fadeUp">
            <div style={styles.dayHeader}>
              <div>
                <div style={styles.dayHeaderDay}>{formatLongDay(selectedDate)}</div>
                <div style={styles.dayHeaderDate}>{formatLongDate(selectedDate)}</div>
              </div>
              <div style={styles.dayCount}>
                {grouped[selectedDate].length} {grouped[selectedDate].length === 1 ? "activity" : "activities"}
              </div>
            </div>
            <div style={styles.timeline}>
              {grouped[selectedDate].map(a => (
                <ActivityCard key={a.id} a={a} friends={friendNames}
                  onToggle={(name) => toggleAttending(a, name)}
                  onEdit={() => openEdit(a)}
                  onDelete={() => deleteActivity(a.id)} />
              ))}
            </div>
          </section>
        )
      )}

      {showForm && (
        <ActivityModal form={form} setForm={setForm} friends={friendNames} isEdit={!!editId}
          onSave={saveActivity}
          onClose={() => { setShowForm(false); setEditId(null); }} />
      )}
    </>
  );
}

function ActivityCard({ a, friends, onToggle, onEdit, onDelete }) {
  const cost = a.cost && parseFloat(a.cost) > 0;
  const attendees = a.attendees || [];
  return (
    <div style={styles.activityCard} className="activity-card">
      <div style={styles.timeCol}>
        <div style={styles.timeMain}>{formatTime(a.start_time)}</div>
        <div style={styles.timeSub}>{formatTime(a.end_time)}</div>
      </div>
      <div style={styles.timeDot}><span style={styles.timeDotInner} /></div>
      <div style={styles.activityBody}>
        <div style={styles.activityTop}>
          <div style={styles.activityTitle}>{a.title}</div>
          <div style={{ display: "flex", gap: 4 }}>
            <button onClick={() => downloadICS(a)} style={styles.iconBtn} title="Add to calendar">
              <Calendar size={14} />
            </button>
            <button onClick={onEdit} style={styles.iconBtn} title="Edit"><Settings size={14} /></button>
            <button onClick={onDelete} style={{ ...styles.iconBtn, color: "#C8553D" }} title="Delete">
              <Trash2 size={14} />
            </button>
          </div>
        </div>
        <div style={styles.activityMeta}>
          {a.location && (<span><MapPin size={12} /> {a.location}</span>)}
          {cost && (<span><DollarSign size={12} /> ${parseFloat(a.cost).toFixed(2)}</span>)}
        </div>
        {a.notes && <div style={styles.activityNotes}>{a.notes}</div>}

        <div style={styles.attendeeBar}>
          <div style={styles.attendeeStack}>
            {attendees.slice(0, 5).map((n, i) => (
              <div key={n} style={{ ...styles.attendeeAv, marginLeft: i === 0 ? 0 : -8, zIndex: 5 - i }}>
                <Avatar name={n} size={28} />
              </div>
            ))}
            {attendees.length > 5 && (
              <div style={{ ...styles.attendeeAv, marginLeft: -8, ...styles.attendeeMore }}>
                +{attendees.length - 5}
              </div>
            )}
            {attendees.length === 0 && <div style={styles.noAttendees}>No one yet</div>}
          </div>
          <div style={styles.attendeeToggles}>
            {friends.map(f => {
              const going = attendees.includes(f);
              return (
                <button key={f} onClick={() => onToggle(f)}
                  style={{
                    ...styles.attendBtn,
                    background: going ? "#5B7B7A" : "transparent",
                    color: going ? "#FAF5EE" : "#5B7B7A",
                    borderColor: "#5B7B7A",
                  }}>
                  {going && <Check size={10} />} {f}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function ActivityModal({ form, setForm, friends, isEdit, onSave, onClose }) {
  const upd = (k, v) => setForm({ ...form, [k]: v });
  const toggleAtt = (n) => {
    const a = form.attendees || [];
    upd("attendees", a.includes(n) ? a.filter(x => x !== n) : [...a, n]);
  };
  return (
    <div style={styles.modalBg} onClick={onClose}>
      <div style={styles.modal} onClick={e => e.stopPropagation()} className="fadeUp">
        <div style={styles.modalHead}>
          <span style={styles.kicker}>{isEdit ? "EDIT ACTIVITY" : "NEW ACTIVITY"}</span>
          <button onClick={onClose} style={styles.iconBtn}><X size={16} /></button>
        </div>
        <input value={form.title} onChange={e => upd("title", e.target.value)}
          placeholder="Activity title (e.g. Sunset sail in Naxos)"
          style={{ ...styles.input, marginBottom: 12, fontFamily: "'Fraunces', serif", fontSize: 20, padding: 14 }} />
        <div style={styles.formGrid}>
          <input type="date" value={form.date} onChange={e => upd("date", e.target.value)} style={styles.input} />
          <div style={{ display: "flex", gap: 8 }}>
            <input type="time" value={form.start_time} onChange={e => upd("start_time", e.target.value)}
              style={{ ...styles.input, flex: 1 }} />
            <input type="time" value={form.end_time} onChange={e => upd("end_time", e.target.value)}
              style={{ ...styles.input, flex: 1 }} />
          </div>
          <input value={form.location} onChange={e => upd("location", e.target.value)}
            placeholder="Location (optional)" style={{ ...styles.input, gridColumn: "1 / -1" }} />
          <input type="number" value={form.cost} onChange={e => upd("cost", e.target.value)}
            placeholder="Cost ($, optional)" style={{ ...styles.input, gridColumn: "1 / -1" }} />
          <textarea value={form.notes} onChange={e => upd("notes", e.target.value)}
            placeholder="Notes (booking ref, dress code, etc.)" rows={3}
            style={{ ...styles.input, gridColumn: "1 / -1", fontFamily: "inherit", resize: "vertical" }} />
        </div>
        <div style={{ ...styles.splitLabel, marginTop: 16 }}>Who's attending?</div>
        <div style={styles.splitChips}>
          {friends.map(f => {
            const on = (form.attendees || []).includes(f);
            return (
              <button key={f} onClick={() => toggleAtt(f)}
                style={{
                  ...styles.splitChip,
                  background: on ? "#5B7B7A" : "transparent",
                  color: on ? "#FAF5EE" : "#5B7B7A",
                  borderColor: "#5B7B7A",
                  display: "inline-flex", alignItems: "center", gap: 6,
                }} className="chip">
                {on && <Check size={10} />} {f}
              </button>
            );
          })}
        </div>
        <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
          <button onClick={onClose} style={{ ...styles.btnGhost, flex: 1 }} className="btn-ghost">Cancel</button>
          <button onClick={onSave} style={{ ...styles.btn, flex: 1, justifyContent: "center" }} className="btn">
            <Check size={14} /> {isEdit ? "Save changes" : "Add activity"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════ SETTINGS VIEW ═══════════════════════

function SettingsView({ me, setMe, friends }) {
  const meFriend = friends.find(f => f.id === me);
  const [handles, setHandles] = useState({ venmo: "", cashapp: "", zelle: "" });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (meFriend) {
      setHandles({
        venmo: meFriend.venmo || "",
        cashapp: meFriend.cashapp || "",
        zelle: meFriend.zelle || "",
      });
    }
  }, [meFriend?.id]);

  const upd = (k, v) => { setHandles({ ...handles, [k]: v }); setSaved(false); };

  const save = async () => {
    if (!meFriend) return;
    setSaving(true);
    await supabase.from("friends").update({
      venmo: handles.venmo || null,
      cashapp: handles.cashapp || null,
      zelle: handles.zelle || null,
    }).eq("id", meFriend.id);
    setSaving(false); setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <section style={styles.card} className="fadeUp">
        <SectionHead icon={<Users size={16} />} label="Who Are You?" />
        <div style={{ color: "#8a7a6a", fontSize: 13, marginBottom: 12 }}>
          Pick yourself from the travelers list. This is saved on your device only —
          each friend picks themselves when they open the site.
        </div>
        <select value={me || ""} onChange={e => setMe(e.target.value)} style={{ ...styles.input, width: "100%" }}>
          <option value="">— select yourself —</option>
          {friends.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
      </section>

      {meFriend && (
        <section style={styles.card} className="fadeUp">
          <SectionHead icon={<CreditCard size={16} />} label={`${meFriend.name}'s Payment Handles`} />
          <div style={{ color: "#8a7a6a", fontSize: 13, marginBottom: 16 }}>
            These let friends pay you with one tap. Saved to the shared trip so others see your handles.
            Leave any blank if you don't use it.
          </div>
          <div style={styles.formGrid}>
            <label style={styles.fieldLabel}>
              <span>Venmo username</span>
              <input value={handles.venmo} onChange={e => upd("venmo", e.target.value)}
                placeholder="kareem-greece (no @)" style={styles.input} />
            </label>
            <label style={styles.fieldLabel}>
              <span>Cash App $cashtag</span>
              <input value={handles.cashapp} onChange={e => upd("cashapp", e.target.value)}
                placeholder="kareem (no $)" style={styles.input} />
            </label>
            <label style={{ ...styles.fieldLabel, gridColumn: "1 / -1" }}>
              <span>Zelle email or phone</span>
              <input value={handles.zelle} onChange={e => upd("zelle", e.target.value)}
                placeholder="kareem@email.com or +1 555 555 5555" style={styles.input} />
            </label>
          </div>
          <button onClick={save} disabled={saving}
            style={{ ...styles.btn, marginTop: 16, justifyContent: "center", padding: 12 }} className="btn">
            <Check size={14} /> {saving ? "Saving…" : saved ? "Saved" : "Save handles"}
          </button>
        </section>
      )}
    </div>
  );
}

// ═══════════════════════ PAY MODAL ═══════════════════════

function PayModal({ from, to, amount, recipient, onClose }) {
  const note = encodeURIComponent(`Greece trip — settle up with ${to}`);
  const amt = amount.toFixed(2);

  const links = [
    {
      key: "venmo", name: "Venmo",
      handle: recipient.venmo,
      url: recipient.venmo
        ? `https://venmo.com/${encodeURIComponent(recipient.venmo)}?txn=pay&amount=${amt}&note=${note}`
        : null,
      color: "#3D95CE",
    },
    {
      key: "cashapp", name: "Cash App",
      handle: recipient.cashapp,
      url: recipient.cashapp
        ? `https://cash.app/$${encodeURIComponent(recipient.cashapp)}/${amt}`
        : null,
      color: "#00D632",
    },
    {
      key: "zelle", name: "Zelle",
      handle: recipient.zelle, url: null,
      color: "#6D1ED4",
    },
  ];

  return (
    <div style={styles.modalBg} onClick={onClose}>
      <div style={styles.modal} onClick={e => e.stopPropagation()} className="fadeUp">
        <div style={styles.modalHead}>
          <span style={styles.kicker}>PAY {to.toUpperCase()}</span>
          <button onClick={onClose} style={styles.iconBtn}><X size={16} /></button>
        </div>
        <div style={{ fontFamily: "'Fraunces', serif", fontSize: 32, color: "#1B4965" }}>
          ${amt}
        </div>
        <div style={{ color: "#8a7a6a", marginBottom: 20 }}>
          {from} owes {to}. Pick a payment method:
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {links.map(l => (
            <div key={l.key} style={styles.payOption}>
              <div style={{ ...styles.payDot, background: l.color }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{l.name}</div>
                <div style={{ fontSize: 12, color: "#8a7a6a" }}>
                  {l.handle ? (l.key === "zelle" ? l.handle : `@${l.handle}`) : "Not set up"}
                </div>
              </div>
              {l.url ? (
                <a href={l.url} target="_blank" rel="noopener noreferrer" style={styles.payOpenBtn}>Open ↗</a>
              ) : l.handle && l.key === "zelle" ? (
                <button onClick={() => navigator.clipboard?.writeText(l.handle).catch(()=>{})}
                  style={styles.payOpenBtn}>Copy</button>
              ) : (
                <span style={{ fontSize: 12, color: "#8a7a6a" }}>—</span>
              )}
            </div>
          ))}
        </div>
        <div style={{ fontSize: 11, color: "#8a7a6a", marginTop: 16, lineHeight: 1.5 }}>
          Venmo & Cash App pre-fill the amount; Zelle is started from your bank app.
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════ HELPERS ═══════════════════════

function Avatar({ name, size = 24 }) {
  const initials = (name || "?").split(" ").map(p => p[0]).join("").slice(0, 2).toUpperCase();
  const palette = ["#C8553D", "#1B4965", "#E8A87C", "#5B7B7A", "#9B5C5C", "#D4A24C", "#7A6B5A"];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  const bg = palette[hash % palette.length];
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%", background: bg, color: "#FAF5EE",
      display: "inline-flex", alignItems: "center", justifyContent: "center",
      fontSize: size * 0.4, fontWeight: 600, border: "2px solid #FAF5EE", flexShrink: 0,
    }}>{initials}</div>
  );
}

function SummaryCard({ label, value, accent }) {
  return (
    <div style={{ ...styles.summaryCard, borderTopColor: accent }}>
      <div style={styles.summaryLabel}>{label}</div>
      <div style={styles.summaryValue}>{value}</div>
    </div>
  );
}

function SectionHead({ icon, label }) {
  return (
    <div style={styles.sectionHead}>
      {icon && <span style={styles.sectionIcon}>{icon}</span>}
      <span style={styles.sectionLabel}>{label.toUpperCase()}</span>
    </div>
  );
}

function formatDay(d) {
  return new Date(d + "T00:00:00").toLocaleDateString("en-US", { weekday: "short" }).toUpperCase();
}
function formatDate(d) {
  return new Date(d + "T00:00:00").toLocaleDateString("en-US", { day: "numeric", month: "short" });
}
function formatLongDay(d) {
  return new Date(d + "T00:00:00").toLocaleDateString("en-US", { weekday: "long" });
}
function formatLongDate(d) {
  return new Date(d + "T00:00:00").toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" });
}
function formatTime(t) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const hh = h % 12 || 12;
  return `${hh}:${String(m).padStart(2, "0")} ${ampm}`;
}

function toICSDate(date, time) {
  const [y, mo, d] = date.split("-");
  const [h, mi] = time.split(":");
  return `${y}${mo}${d}T${h}${mi}00`;
}
function escICS(s) {
  return (s || "").replace(/\\/g, "\\\\").replace(/,/g, "\\,").replace(/;/g, "\\;").replace(/\n/g, "\\n");
}
function buildICS(activities) {
  const stamp = new Date().toISOString().replace(/[-:.]/g, "").slice(0, 15) + "Z";
  const events = activities.map(a => {
    const desc = [
      a.notes,
      a.cost > 0 ? `Cost: $${parseFloat(a.cost).toFixed(2)}` : "",
      (a.attendees && a.attendees.length) ? `Attending: ${a.attendees.join(", ")}` : "",
    ].filter(Boolean).join("\n");
    return [
      "BEGIN:VEVENT",
      `UID:${a.id}@greece-trip`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${toICSDate(a.date, a.start_time)}`,
      `DTEND:${toICSDate(a.date, a.end_time || a.start_time)}`,
      `SUMMARY:${escICS(a.title)}`,
      a.location ? `LOCATION:${escICS(a.location)}` : "",
      desc ? `DESCRIPTION:${escICS(desc)}` : "",
      "END:VEVENT"
    ].filter(Boolean).join("\r\n");
  }).join("\r\n");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Greece Trip//EN", "CALSCALE:GREGORIAN", events, "END:VCALENDAR"].join("\r\n");
}
function downloadFile(name, content) {
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function downloadICS(activity) {
  downloadFile(`${activity.title.replace(/[^a-z0-9]/gi, "-").toLowerCase()}.ics`, buildICS([activity]));
}
function downloadAllICS(activities) {
  if (!activities.length) return;
  downloadFile("greece-trip.ics", buildICS(activities));
}

// ═══════════════════════ STYLES ═══════════════════════

const globalCSS = `
@import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,300;9..144,400;9..144,500;9..144,600;9..144,800&family=Outfit:wght@300;400;500;600&display=swap');
* { box-sizing: border-box; }
body { margin: 0; }
.grain::before {
  content: ''; position: fixed; inset: 0;
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.4'/%3E%3C/svg%3E");
  opacity: 0.06; pointer-events: none; z-index: 1;
}
.fadeUp { animation: fadeUp 0.5s ease-out backwards; }
@keyframes fadeUp { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
input, select, button, textarea { font-family: 'Outfit', sans-serif; }
input:focus, select:focus, textarea:focus { outline: none; border-color: #1B4965 !important; }
.chip { transition: all 0.15s ease; }
.chip:hover { transform: translateY(-1px); }
.btn:hover { background: #143850 !important; }
.btn-ghost:hover { background: #f0e7dc !important; }
.expense-row:hover { background: #faf5ee !important; }
.activity-card:hover { box-shadow: 0 4px 16px rgba(42,30,21,0.08) !important; }
.pay-btn:hover { background: rgba(232,168,124,0.15) !important; }
@media (max-width: 768px) {
  .two-col { grid-template-columns: 1fr !important; }
}
`;

const styles = {
  page: { minHeight: "100vh", background: "#FAF5EE", fontFamily: "'Outfit', sans-serif", color: "#2a1e15", position: "relative" },
  container: { maxWidth: 1200, margin: "0 auto", padding: "48px 32px 64px", position: "relative", zIndex: 2 },
  header: { marginBottom: 24 },
  headerTop: { display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, letterSpacing: "0.18em", color: "#8a7a6a", marginBottom: 16, fontWeight: 500 },
  kicker: { fontSize: 11, letterSpacing: "0.18em", color: "#8a7a6a", fontWeight: 500 },
  dateline: { fontStyle: "italic", letterSpacing: "0.05em" },
  title: { fontFamily: "'Fraunces', serif", fontSize: "clamp(48px, 8vw, 96px)", fontWeight: 400, lineHeight: 0.95, margin: 0, letterSpacing: "-0.02em", color: "#1B4965" },
  titleEm: { fontStyle: "italic", color: "#C8553D", fontWeight: 300 },
  divider: { display: "flex", alignItems: "center", gap: 12, marginTop: 24 },
  dividerLine: { flex: 1, height: 1, background: "#d4c4a8" },
  dividerDot: { color: "#C8553D", fontSize: 10 },
  tabBar: { display: "flex", gap: 4, borderBottom: "1px solid #ebe0cc", marginBottom: 32 },
  tab: { display: "inline-flex", alignItems: "center", gap: 6, padding: "12px 20px", background: "transparent", border: "none", borderBottom: "2px solid transparent", fontSize: 13, fontWeight: 500, letterSpacing: "0.04em", cursor: "pointer", transition: "all 0.15s" },
  summaryGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 16, marginBottom: 32 },
  summaryCard: { background: "#fff", padding: "20px 22px", borderTop: "3px solid", boxShadow: "0 1px 0 rgba(42,30,21,0.04), 0 8px 24px rgba(42,30,21,0.04)" },
  summaryLabel: { fontSize: 10, letterSpacing: "0.15em", color: "#8a7a6a", fontWeight: 500, marginBottom: 8 },
  summaryValue: { fontFamily: "'Fraunces', serif", fontSize: 32, fontWeight: 500, color: "#1B4965", lineHeight: 1 },
  twoCol: { display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 24 },
  col: { display: "flex", flexDirection: "column", gap: 24 },
  card: { background: "#fff", padding: 28, boxShadow: "0 1px 0 rgba(42,30,21,0.04), 0 8px 24px rgba(42,30,21,0.04)" },
  sectionHead: { display: "flex", alignItems: "center", gap: 8, paddingBottom: 14, marginBottom: 20, borderBottom: "1px solid #ebe0cc" },
  sectionIcon: { color: "#C8553D", display: "flex" },
  sectionLabel: { fontSize: 11, letterSpacing: "0.18em", fontWeight: 600, color: "#1B4965" },
  friendList: { display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  friendChip: { display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 6px 6px 8px", background: "#faf0e0", border: "1px solid #ebe0cc", borderRadius: 999, fontSize: 14, fontWeight: 500 },
  youBadge: { fontSize: 9, letterSpacing: "0.1em", color: "#C8553D", fontWeight: 600, marginLeft: 6, padding: "2px 6px", background: "#fff", borderRadius: 999 },
  chipClose: { background: "transparent", border: "none", cursor: "pointer", width: 22, height: 22, borderRadius: "50%", display: "inline-flex", alignItems: "center", justifyContent: "center", color: "#8a7a6a" },
  inputRow: { display: "flex", gap: 8 },
  input: { flex: 1, padding: "12px 14px", border: "1px solid #ebe0cc", background: "#faf5ee", fontSize: 14, color: "#2a1e15", borderRadius: 2, transition: "border-color 0.15s", width: "100%" },
  fieldLabel: { display: "flex", flexDirection: "column", gap: 6, fontSize: 11, letterSpacing: "0.12em", color: "#8a7a6a", fontWeight: 500 },
  btn: { display: "inline-flex", alignItems: "center", gap: 6, padding: "10px 18px", background: "#1B4965", color: "#FAF5EE", border: "none", fontSize: 13, fontWeight: 500, letterSpacing: "0.04em", cursor: "pointer", borderRadius: 2, transition: "background 0.15s" },
  btnGhost: { display: "inline-flex", alignItems: "center", gap: 6, padding: "10px 18px", background: "#faf0e0", color: "#1B4965", border: "1px solid #ebe0cc", fontSize: 13, fontWeight: 500, letterSpacing: "0.04em", cursor: "pointer", borderRadius: 2, transition: "background 0.15s" },
  formGrid: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 16 },
  splitLabel: { fontSize: 11, letterSpacing: "0.15em", color: "#8a7a6a", fontWeight: 500, marginBottom: 10 },
  splitChips: { display: "flex", flexWrap: "wrap", gap: 6 },
  splitChip: { padding: "6px 14px", border: "1px solid", borderRadius: 999, fontSize: 13, cursor: "pointer", fontWeight: 500 },
  empty: { fontSize: 13, fontStyle: "italic", color: "#8a7a6a", padding: "12px 0" },
  expenseList: { display: "flex", flexDirection: "column" },
  expenseRow: { display: "grid", gridTemplateColumns: "auto 1fr auto auto", gap: 14, alignItems: "center", padding: "14px 8px", borderBottom: "1px solid #f0e7dc", transition: "background 0.15s" },
  catTag: { fontSize: 9, letterSpacing: "0.12em", fontWeight: 600, color: "#fff", padding: "3px 8px", borderRadius: 2 },
  expenseMain: { minWidth: 0 },
  expenseDesc: { fontFamily: "'Fraunces', serif", fontSize: 17, fontWeight: 500, color: "#2a1e15", marginBottom: 2 },
  expenseMeta: { fontSize: 12, color: "#8a7a6a" },
  expenseAmt: { fontFamily: "'Fraunces', serif", fontSize: 18, fontWeight: 500, color: "#1B4965" },
  iconBtn: { background: "transparent", border: "none", cursor: "pointer", color: "#1B4965", padding: 6, borderRadius: 2, display: "flex" },
  settleList: { display: "flex", flexDirection: "column", gap: 16 },
  settleBlock: { paddingBottom: 16, borderBottom: "1px solid rgba(232,168,124,0.15)" },
  settleRow: { display: "grid", gridTemplateColumns: "1fr auto 1fr auto", alignItems: "center", gap: 10 },
  settleName: { fontFamily: "'Fraunces', serif", fontSize: 16, color: "#FAF5EE" },
  settleAmt: { fontFamily: "'Fraunces', serif", fontSize: 18, fontWeight: 500, color: "#E8A87C", textAlign: "right" },
  payBtn: { display: "inline-flex", alignItems: "center", gap: 6, marginTop: 10, padding: "6px 12px", background: "transparent", color: "#E8A87C", border: "1px solid rgba(232,168,124,0.4)", fontSize: 11, letterSpacing: "0.08em", fontWeight: 500, cursor: "pointer", borderRadius: 2, transition: "background 0.15s" },
  balanceList: { display: "flex", flexDirection: "column", gap: 12 },
  balanceRow: { display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: 12, borderBottom: "1px solid #f0e7dc" },
  balanceName: { fontSize: 15, fontWeight: 500 },
  balanceAmt: { fontFamily: "'Fraunces', serif", fontSize: 17, fontWeight: 500 },
  catList: { display: "flex", flexDirection: "column", gap: 14 },
  catRowTop: { display: "flex", alignItems: "center", gap: 8, marginBottom: 6 },
  catDot: { width: 8, height: 8, borderRadius: 2 },
  catName: { flex: 1, fontSize: 14, fontWeight: 500 },
  catAmt: { fontFamily: "'Fraunces', serif", fontSize: 15, color: "#1B4965" },
  barTrack: { height: 4, background: "#f0e7dc", borderRadius: 2, overflow: "hidden" },
  barFill: { height: "100%", transition: "width 0.4s ease" },
  itinHeader: { display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 24, gap: 16, flexWrap: "wrap" },
  dateNav: { display: "flex", alignItems: "center", gap: 8, marginBottom: 24, padding: 8, background: "#fff", boxShadow: "0 1px 0 rgba(42,30,21,0.04)" },
  dateNavBtn: { background: "transparent", border: "none", cursor: "pointer", padding: 8, color: "#1B4965", display: "flex" },
  datePills: { display: "flex", gap: 6, overflowX: "auto", flex: 1, scrollbarWidth: "thin" },
  datePill: { padding: "8px 14px", border: "1px solid #ebe0cc", background: "transparent", color: "#1B4965", cursor: "pointer", borderRadius: 2, textAlign: "center", minWidth: 70, transition: "all 0.15s" },
  datePillDay: { fontSize: 10, letterSpacing: "0.12em", fontWeight: 600, opacity: 0.7 },
  datePillNum: { fontFamily: "'Fraunces', serif", fontSize: 14, marginTop: 2 },
  dayPanel: { background: "#fff", padding: 28, boxShadow: "0 1px 0 rgba(42,30,21,0.04), 0 8px 24px rgba(42,30,21,0.04)" },
  dayHeader: { display: "flex", justifyContent: "space-between", alignItems: "flex-end", paddingBottom: 20, marginBottom: 24, borderBottom: "1px solid #ebe0cc" },
  dayHeaderDay: { fontFamily: "'Fraunces', serif", fontSize: 28, fontStyle: "italic", color: "#C8553D" },
  dayHeaderDate: { fontSize: 14, color: "#8a7a6a", marginTop: 4 },
  dayCount: { fontSize: 11, letterSpacing: "0.15em", color: "#8a7a6a", fontWeight: 500 },
  timeline: { display: "flex", flexDirection: "column", gap: 20 },
  activityCard: { display: "grid", gridTemplateColumns: "auto auto 1fr", gap: 16, padding: 16, background: "#faf5ee", borderLeft: "3px solid #C8553D", borderRadius: 2, transition: "box-shadow 0.15s" },
  timeCol: { textAlign: "right", paddingTop: 2, minWidth: 70 },
  timeMain: { fontFamily: "'Fraunces', serif", fontSize: 18, fontWeight: 500, color: "#1B4965" },
  timeSub: { fontSize: 11, color: "#8a7a6a", marginTop: 2 },
  timeDot: { display: "flex", justifyContent: "center", paddingTop: 6 },
  timeDotInner: { width: 10, height: 10, borderRadius: "50%", background: "#C8553D", border: "2px solid #fff", boxShadow: "0 0 0 1px #C8553D" },
  activityBody: { minWidth: 0 },
  activityTop: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 6 },
  activityTitle: { fontFamily: "'Fraunces', serif", fontSize: 20, fontWeight: 500, color: "#2a1e15", lineHeight: 1.2 },
  activityMeta: { display: "flex", flexWrap: "wrap", gap: 16, fontSize: 12, color: "#8a7a6a", marginBottom: 8 },
  activityNotes: { fontSize: 13, color: "#5a4a3a", lineHeight: 1.5, padding: "10px 12px", background: "#fff", borderRadius: 2, marginBottom: 12, fontStyle: "italic" },
  attendeeBar: { display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, paddingTop: 12, borderTop: "1px dashed #ebe0cc" },
  attendeeStack: { display: "flex", alignItems: "center" },
  attendeeAv: { display: "flex" },
  attendeeMore: { width: 28, height: 28, borderRadius: "50%", background: "#8a7a6a", color: "#FAF5EE", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 600, border: "2px solid #FAF5EE" },
  noAttendees: { fontSize: 12, color: "#8a7a6a", fontStyle: "italic" },
  attendeeToggles: { display: "flex", flexWrap: "wrap", gap: 4 },
  attendBtn: { padding: "4px 10px", border: "1px solid", borderRadius: 999, fontSize: 11, cursor: "pointer", fontWeight: 500, display: "inline-flex", alignItems: "center", gap: 4, transition: "all 0.15s" },
  modalBg: { position: "fixed", inset: 0, background: "rgba(42,30,21,0.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 100, backdropFilter: "blur(2px)" },
  modal: { background: "#FAF5EE", padding: 32, maxWidth: 540, width: "100%", maxHeight: "90vh", overflowY: "auto", boxShadow: "0 20px 60px rgba(0,0,0,0.3)" },
  modalHead: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  payOption: { display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", background: "#fff", border: "1px solid #ebe0cc" },
  payDot: { width: 10, height: 10, borderRadius: "50%" },
  payOpenBtn: { padding: "6px 14px", background: "#1B4965", color: "#FAF5EE", border: "none", fontSize: 12, fontWeight: 500, letterSpacing: "0.04em", cursor: "pointer", textDecoration: "none", borderRadius: 2 },
  footer: { marginTop: 48, textAlign: "center", fontSize: 12, letterSpacing: "0.15em", color: "#8a7a6a", fontStyle: "italic" },
  footerDot: { margin: "0 12px" },
};
