"use client";

import { FormEvent, ReactNode, useEffect, useState } from "react";
import { ClothingRail } from "@/components/ClothingRail";

// Public landing page of the SnapFit service: what it does, the plans,
// and the application form. Stores get their login from the superadmin.

interface Plan {
  id: string;
  name: string;
  price: number;
  sessions: number;
  features: string[];
  highlight: boolean;
}

const som = (n: number) => `${n.toLocaleString("ru-RU").replace(/,/g, " ")} so'm`;

const FEATURES: { title: string; text: string; icon: ReactNode }[] = [
  {
    title: "Jonli kiyinish",
    text: "Mijoz kameraga qaraydi va tanlagan kiyimi videoda unga darhol kiydiriladi. Harakat qilsa, kiyim ham birga harakatlanadi.",
    icon: <path d="M4 7.5h3l1.5-2h7L17 7.5h3v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />,
  },
  {
    title: "Rasmda kiyib ko'rish",
    text: "Kamera bo'lmasa, mijoz o'z rasmini yuklaydi va kiyimni rasmda ko'radi.",
    icon: <><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><circle cx="9" cy="10" r="1.8" /><path d="M20.5 15.5l-5-5L6 19.5" /></>,
  },
  {
    title: "Tayyor onlayn do'kon",
    text: "Katalog, savat, buyurtma va admin panel bitta joyda. Buyurtmalar Telegram'ga keladi.",
    icon: <path d="M4 9.5L5.5 4h13L20 9.5M4 9.5h16M4 9.5v10.5h16V9.5M9.5 20v-5h5v5" />,
  },
  {
    title: "Do'kon uchun ekran",
    text: "Do'konga katta ekran va kamera qo'yamiz. Xaridor kiyinish xonasiga kirmasdan kiyimni o'zida ko'radi.",
    icon: <><rect x="3" y="4" width="18" height="12" rx="1.5" /><path d="M8.5 20h7M12 16v4" /></>,
  },
];

const STEPS = [
  { n: "01", title: "Ariza qoldirasiz", text: "Pastdagi formani to'ldirasiz va biz siz bilan bog'lanamiz." },
  { n: "02", title: "Login va parol olasiz", text: "Tarifni tanlaysiz, biz do'koningizga hisob ochib, kirish ma'lumotlarini beramiz." },
  { n: "03", title: "Kiyimlarni yuklaysiz", text: "Admin panelga kiyim rasmlarini qo'shasiz va mijozlar ularni darhol kiyib ko'radi." },
];

export default function Landing() {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [planId, setPlanId] = useState("");

  useEffect(() => {
    fetch("/api/plans", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((list: Plan[]) => {
        setPlans(list);
        const pick = list.find((p) => p.highlight) ?? list[0];
        if (pick) setPlanId(pick.id);
      })
      .catch(() => setPlans([]));
  }, []);

  function choose(id: string) {
    setPlanId(id);
    document.getElementById("ariza")?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <main className="store lp">
      {/* nav */}
      <header className="lp-nav px-site">
        <a href="#" className="lp-logo">
          SnapFit<span className="live-dot" aria-hidden />
        </a>
        <nav className="nav hidden md:flex items-center gap-8 text-[14px]">
          <a href="#imkoniyatlar">Imkoniyatlar</a>
          <a href="#qanday">Qanday ishlaydi</a>
          <a href="#tariflar">Tariflar</a>
          <a href="#ariza">Ariza</a>
        </nav>
        <div className="flex items-center gap-2">
          <a href="/admin" className="pill-cta">Kirish</a>
          <a href="#ariza" className="btn sm hidden sm:inline-flex">Ariza qoldirish</a>
        </div>
      </header>

      {/* hero: the admin's own clothes hang on the rail */}
      <section className="lp-wall">
        <div className="px-site lp-wall-head lp-hero-text">
          <div>
            <p className="lp-eyebrow"><span className="live-dot" aria-hidden /> Jonli SI kiyinish</p>
            <h1 className="display lp-h1">
              Mijoz kiyimni sotib olishdan <em>oldin o&apos;zida</em> ko&apos;radi
            </h1>
            <p className="lp-lead">
              SnapFit onlayn do&apos;koningizga va do&apos;kondagi ekranga jonli virtual kiyinishni qo&apos;shadi.
              Xaridor ishonch bilan sotib oladi, sizda esa qaytarishlar kamayadi.
            </p>
          </div>
          <div className="ctas">
            <a href="#ariza" className="btn dark">
              Ariza qoldirish <Arrow />
            </a>
            <a href="/shop" className="btn ghost">Demo do&apos;konni ko&apos;rish</a>
          </div>
        </div>
        <ClothingRail />
      </section>

      {/* features */}
      <section id="imkoniyatlar" className="px-site lp-sec">
        <p className="lp-kicker">Imkoniyatlar</p>
        <h2 className="display lp-h2">Kiyinish xonasi endi ekranda</h2>
        <div className="lp-feats">
          {FEATURES.map((f) => (
            <article key={f.title} className="lp-feat">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                {f.icon}
              </svg>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* how it works */}
      <section id="qanday" className="px-site lp-sec">
        <p className="lp-kicker">Qanday ishlaydi</p>
        <h2 className="display lp-h2">Uch qadamda ulanasiz</h2>
        <div className="lp-steps">
          {STEPS.map((s) => (
            <div key={s.n} className="lp-step">
              <span className="display">{s.n}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </div>
          ))}
        </div>
        <div className="lp-gallery">
          {[
            { src: "/landing/site-catalog.jpg", cap: "Katalog va kiyib ko'rish tugmasi" },
            { src: "/landing/site-checkout.jpg", cap: "Savat va buyurtma" },
            { src: "/landing/site-admin.jpg", cap: "Do'kon admin paneli" },
          ].map((g) => (
            <figure key={g.src} className="lp-shot">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={g.src} alt={g.cap} loading="lazy" />
              <figcaption>{g.cap}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* plans */}
      <section id="tariflar" className="px-site lp-sec">
        <p className="lp-kicker">Tariflar</p>
        <h2 className="display lp-h2">Oylik obuna</h2>
        <p className="lp-lead !mt-3">Bitta seans bu bitta mijozning jonli kiyinishi. Tarifni istalgan oyda almashtirish mumkin.</p>
        <div className="lp-plans">
          {plans === null && <p className="muted-fg">Yuklanmoqda…</p>}
          {plans?.map((p) => (
            <article key={p.id} className={`lp-plan ${p.highlight ? "hi" : ""}`}>
              {p.highlight && <span className="lp-tag">Ko&apos;p tanlanadi</span>}
              <h3>{p.name}</h3>
              <p className="lp-price tnum">
                {som(p.price)}
                <small> / oy</small>
              </p>
              <p className="lp-sessions tnum">Oyiga {p.sessions.toLocaleString("ru-RU")} ta jonli seans</p>
              <ul>
                {p.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              <button type="button" className={`btn sm ${p.highlight ? "" : "ghost"}`} onClick={() => choose(p.id)}>
                Shu tarifni tanlash
              </button>
            </article>
          ))}
        </div>
      </section>

      {/* application */}
      <section id="ariza" className="px-site lp-sec">
        <div className="lp-apply">
          <div>
            <p className="lp-kicker">Ariza</p>
            <h2 className="display lp-h2">Do&apos;koningizni ulaymiz</h2>
            <p className="lp-lead !mt-3">
              Arizani ko&apos;rib chiqib, siz bilan telefon orqali bog&apos;lanamiz va admin panelga kirish uchun login
              hamda parol beramiz.
            </p>
            <p className="lp-lead !mt-6 text-[14px]">
              Hisobingiz bormi? <a href="/admin" className="underline">Admin panelga kiring</a>
            </p>
          </div>
          <ApplyForm plans={plans ?? []} planId={planId} setPlanId={setPlanId} />
        </div>
      </section>

      <footer className="px-site lp-foot">
        <span className="lp-logo !text-[20px]">SnapFit</span>
        <span>Buxoro, 2026</span>
        <a href="/shop" className="underline">Demo do&apos;kon</a>
      </footer>
    </main>
  );
}

function ApplyForm({ plans, planId, setPlanId }: { plans: Plan[]; planId: string; setPlanId: (id: string) => void }) {
  const [form, setForm] = useState({ name: "", storeName: "", phone: "+998 ", city: "", comment: "", website: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (form.name.trim().length < 2) return setError("Ismingizni kiriting");
    if (form.storeName.trim().length < 2) return setError("Do'kon nomini kiriting");
    if (form.phone.replace(/\D/g, "").length < 12) return setError("Telefon raqamini to'liq kiriting");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, planId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Arizani yuborib bo'lmadi");
        return;
      }
      setDone(true);
    } catch {
      setError("Server bilan bog'lanib bo'lmadi");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="lp-form lp-done">
        <span className="live-dot" aria-hidden />
        <h3 className="display">Arizangiz qabul qilindi</h3>
        <p>Tez orada {form.phone.trim()} raqamiga qo&apos;ng&apos;iroq qilamiz va login hamda parolni beramiz.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="lp-form" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Ismingiz">
          <input value={form.name} onChange={set("name")} autoComplete="name" maxLength={80} />
        </Field>
        <Field label="Do'kon nomi">
          <input value={form.storeName} onChange={set("storeName")} autoComplete="organization" maxLength={80} />
        </Field>
        <Field label="Telefon">
          <input value={form.phone} onChange={set("phone")} type="tel" autoComplete="tel" maxLength={30} />
        </Field>
        <Field label="Shahar">
          <input value={form.city} onChange={set("city")} placeholder="Buxoro" maxLength={60} />
        </Field>
      </div>
      <Field label="Tarif">
        <select value={planId} onChange={(e) => setPlanId(e.target.value)}>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}, {som(p.price)} / oy
            </option>
          ))}
        </select>
      </Field>
      <Field label="Izoh (ixtiyoriy)">
        <textarea value={form.comment} onChange={set("comment")} rows={3} maxLength={500} />
      </Field>
      {/* bot trap: real people never see or fill this */}
      <input className="lp-trap" tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} aria-hidden />
      {error && <p className="lp-err">{error}</p>}
      <button type="submit" disabled={busy} className="btn w-full justify-center mt-2">
        {busy ? "Yuborilmoqda…" : "Ariza yuborish"}
      </button>
    </form>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="lp-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function Arrow() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <path d="M4 12h15M13 6l6 6-6 6" />
    </svg>
  );
}
