import { useEffect } from "react";
import {
  ArrowRight, BarChart3, BadgeCheck, CheckCircle2, Languages, LogIn, MessageCircle, Plus,
  QrCode, ScanLine, Smartphone, Sparkles, Store, Zap,
} from "lucide-react";
import Brand from "../components/Brand";
import { PLANS, PORTAL_NAME, SUPPORT_WHATSAPP, type PlanCode } from "../config";

const waHref = (text: string) => SUPPORT_WHATSAPP ? `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(text)}` : "/admin";
const DEMO_MSG = `Hi! I own a cake shop and want a QR menu on ${PORTAL_NAME}. Please share details.`;

const FEATURES = [
  { icon: QrCode, cls: "", title: "QR menu in minutes", text: "Every shop gets its own menu link and a printable A5 table standee with QR code." },
  { icon: MessageCircle, cls: "green", title: "Orders on WhatsApp", text: "Customers pick a cake, weight and message — the inquiry arrives on your WhatsApp, ready to confirm." },
  { icon: Zap, cls: "butter", title: "Fast on every phone", text: "Built for budget Android phones and slow networks. The menu opens in a blink." },
  { icon: Languages, cls: "", title: "English + ગુજરાતી", text: "Write cake names and notes in Gujarati. The menu font supports it beautifully." },
  { icon: BarChart3, cls: "green", title: "Know what sells", text: "See menu views, WhatsApp inquiries per day and your most-viewed cakes." },
  { icon: Store, cls: "butter", title: "Made for franchises", text: "Each branch has its own menu, prices and photos. Owners manage only their store." },
];

const STEPS = [
  { title: "We register your shop", text: "Message us on WhatsApp. We create your store and send your login email and password." },
  { title: "Add cakes & print QR", text: "Upload photos, set price per kg and minimum weight, then print your A5 standee." },
  { title: "Receive WhatsApp inquiries", text: "Customers scan, choose and tap “Send inquiry”. You confirm the order on WhatsApp." },
];

const FAQ = [
  { q: "Do my customers need to install an app?", a: "No. They just scan the QR code with their phone camera and the menu opens in the browser." },
  { q: "How do customers order?", a: "They choose a cake, weight, message and date. A pre-filled WhatsApp message comes to your shop number with the estimated price. You confirm the final price and payment with them." },
  { q: "Can I write in Gujarati?", a: "Yes. Cake names, descriptions, notes and offers can be written in Gujarati or English." },
  { q: "How do I get an account?", a: "Accounts are created by our team so every shop is verified. Message us on WhatsApp and we will set up your store, usually the same day." },
  { q: "What happens after the free trial?", a: "Choose a plan and pay with UPI AutoPay or card. If you don’t renew, your menu stays online for 7 more days so you never lose customers suddenly." },
  { q: "Can I use photos from the internet?", a: "Please upload only photos of your own cakes and your own logo. This keeps your menu genuine and avoids copyright issues." },
];

export default function Landing() {
  useEffect(() => { document.title = `${PORTAL_NAME} — QR cake menu & WhatsApp orders`; }, []);
  const planOrder: PlanCode[] = ["basic_monthly", "pro_monthly", "basic_yearly"];

  return (
    <>
      <header className="nav">
        <div className="container">
          <Brand />
          <nav className="nav-links" aria-label="Sections">
            <a href="#features">Features</a><a href="#how">How it works</a><a href="#pricing">Pricing</a><a href="#faq">FAQ</a>
          </nav>
          <span className="spacer" />
          <a className="btn sm" href="/admin"><LogIn size={18} />Store login</a>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="container">
            <div className="stack loose">
              <span className="tag butter reveal" style={{ width: "fit-content" }}><Sparkles size={14} /> For cake shops in Gujarat</span>
              <h1 className="reveal d1">Your cake menu on every table. <em>Orders on WhatsApp.</em></h1>
              <p className="lead reveal d2">A beautiful QR-code menu for your cake shop. Customers browse cakes, pick the weight and send the inquiry straight to your WhatsApp — no app, no commission.</p>
              <p className="gu reveal d2" lang="gu">QR સ્કેન કરો, કેક પસંદ કરો, WhatsApp પર ઓર્ડર કરો.</p>
              <div className="row wrap reveal d3">
                <a className="btn wa lg" href={waHref(DEMO_MSG)} target="_blank" rel="noopener noreferrer"><MessageCircle size={20} />Get started on WhatsApp</a>
                <a className="btn lg" href="/s/demo-cake-shop">See demo menu <ArrowRight size={18} /></a>
              </div>
              <div className="trust reveal d3">
                <span><CheckCircle2 size={18} />14-day free trial</span>
                <span><CheckCircle2 size={18} />No commission</span>
                <span><CheckCircle2 size={18} />UPI AutoPay</span>
              </div>
            </div>
            <div className="phone-wrap reveal d2" aria-hidden>
              <PhoneMockup />
              <div className="float-card a"><MessageCircle size={18} color="var(--wa)" />New inquiry · 1.5 kg</div>
              <div className="float-card b"><ScanLine size={18} color="var(--primary)" />128 menu views today</div>
            </div>
          </div>
        </section>

        <section id="features" className="section alt-bg">
          <div className="container">
            <div className="section-head center">
              <span className="eyebrow">Features</span>
              <h2>Everything a cake shop needs</h2>
              <p className="muted">Simple for owners, delightful for customers.</p>
            </div>
            <div className="feature-grid">
              {FEATURES.map(({ icon: Icon, cls, title, text }) => (
                <div key={title} className="card feature">
                  <span className={`ic ${cls}`}><Icon size={26} /></span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="how" className="section">
          <div className="container">
            <div className="section-head center">
              <span className="eyebrow">How it works</span>
              <h2>Live in 3 simple steps</h2>
            </div>
            <ol className="steps" style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {STEPS.map((s, i) => (
                <li key={s.title} className="card step">
                  <span className="num">{i + 1}</span>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="pricing" className="section alt-bg">
          <div className="container">
            <div className="section-head center">
              <span className="eyebrow">Pricing</span>
              <h2>Simple plans. 14 days free.</h2>
              <p className="muted">Pay with UPI AutoPay or card. Cancel anytime.</p>
            </div>
            <div className="plan-grid">
              {planOrder.map((code) => {
                const p = PLANS[code];
                const featured = code === "pro_monthly";
                return (
                  <div key={code} className={`card plan-card${featured ? " featured" : ""}`}>
                    {featured && <span className="tag butter ribbon"><BadgeCheck size={14} />Most popular</span>}
                    <strong className="h3">{p.label}</strong>
                    <div className="price">{p.price}<small> / {p.per}</small></div>
                    <ul>{p.features.map((f) => <li key={f}><CheckCircle2 size={18} />{f}</li>)}</ul>
                    <a className={`btn block ${featured ? "primary" : ""}`} href={waHref(`Hi! I'd like the ${p.label} plan for my cake shop.`)} target="_blank" rel="noopener noreferrer">Start free trial</a>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section id="faq" className="section">
          <div className="container">
            <div className="section-head center"><span className="eyebrow">FAQ</span><h2>Questions shop owners ask</h2></div>
            <div className="faq">
              {FAQ.map((f) => (
                <details key={f.q}><summary>{f.q}<Plus size={20} aria-hidden /></summary><p>{f.a}</p></details>
              ))}
            </div>
          </div>
        </section>

        <section id="contact" className="section" style={{ paddingTop: 0 }}>
          <div className="container">
            <div className="cta-band">
              <Smartphone size={36} />
              <h2>Ready to put your cakes on WhatsApp?</h2>
              <p>Message us and we’ll set up your shop — usually the same day. <span lang="gu">આજે જ શરૂ કરો!</span></p>
              <a className="btn butter lg" href={waHref(DEMO_MSG)} target="_blank" rel="noopener noreferrer" style={{ position: "relative" }}><MessageCircle size={20} />Chat on WhatsApp</a>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container">
          <div className="stack tight">
            <Brand />
            <p>QR cake menus and WhatsApp inquiries for cake shops in Gujarat.</p>
            <p className="xs">© {new Date().getFullYear()} {PORTAL_NAME}. Photos and logos on store menus belong to each store.</p>
          </div>
          <div><h4>Product</h4><div className="stack tight" style={{ gap: 0 }}><a href="#features">Features</a><a href="#pricing">Pricing</a><a href="/s/demo-cake-shop">Demo menu</a></div></div>
          <div><h4>Shops</h4><div className="stack tight" style={{ gap: 0 }}><a href="/admin">Store login</a><a href={waHref(DEMO_MSG)} target="_blank" rel="noopener noreferrer">Contact on WhatsApp</a></div></div>
        </div>
      </footer>
    </>
  );
}

function PhoneMockup() {
  const cakes = [
    { t: "Chocolate Truffle", p: "₹600/kg", art: "cake-art-1" },
    { t: "Butterscotch", p: "₹500/kg", art: "cake-art-2" },
    { t: "Red Velvet", p: "₹750/kg", art: "cake-art-3" },
    { t: "કેસર પિસ્તા", p: "₹700/kg", art: "cake-art-4" },
  ];
  return (
    <div className="phone">
      <div className="phone-screen">
        <div className="phone-notch" />
        <div className="pm-head">
          <div className="pm-logo">S</div>
          <div><div className="pm-title">Sweet Corner</div><div className="pm-sub">Satellite, Ahmedabad</div></div>
        </div>
        <div className="pm-offer">🎉 Diwali offer: 10% off on 1 kg+</div>
        <div className="pm-chips"><span className="on">All</span><span>Birthday</span><span>Anniversary</span><span>Photo</span></div>
        <div className="pm-grid">
          {cakes.map((c) => (
            <div key={c.t} className="pm-card"><div className={`img ${c.art}`} /><div className="t">{c.t}</div><div className="p">{c.p}</div></div>
          ))}
        </div>
        <div className="pm-wa">Send inquiry on WhatsApp</div>
      </div>
    </div>
  );
}
