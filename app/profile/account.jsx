"use client";
import { useState, useEffect, useRef } from "react";
import {StoreHeader,StoreFooter} from '../store-frame'
import {UserRound,Package,Heart,MapPin,Bell,Shield,LogOut,ArrowLeft,ChevronRight,PanelsTopLeft} from 'lucide-react'
import Orders from "./orders";
import AccountSeason from '../account-season'
import ProfileStatus from "./status";
const labels = [
  "My profile",
  "My orders",
  "Wishlist",
  "Saved addresses",
  "Notifications",
  "Privacy & security",
];
const icons = ["user", "orders", "heart", "pin", "bell", "shield"];
function icon(name){
  const Glyph={user:UserRound,orders:Package,heart:Heart,pin:MapPin,bell:Bell,shield:Shield,out:LogOut}[name]
  return <Glyph size={19} aria-hidden/>
}
export default function Account({ initialUser = null }) {
  const [user, setUser] = useState(initialUser),
    [isAdmin, setAdmin] = useState(initialUser?.isAdmin === true),
    [tab, T] = useState(null),
    [note, N] = useState(""),
    [busy, B] = useState(false);
  const modal = useRef(null);
  useEffect(() => {
    let active = true;
    if (new URLSearchParams(location.search).has("orders")) T(1);
    if (!initialUser) fetch("/auth/profile", { cache: "no-store", signal: AbortSignal.timeout(25000) })
      .then(async (r) => {
        if (!active) return;
        if (r.status === 401) return location.replace("/login");
        if (!r.ok) throw Error();
        const profile = await r.json();
        if (active) {
          setAdmin(profile.isAdmin === true);
          setUser(profile);
        }
      })
      .catch(() => { if (active) N("Unable to load your profile."); });
    const reload = (e) => {
      if (e.persisted) location.reload();
    };
    window.addEventListener("pageshow", reload);
    return () => {
      active = false;
      window.removeEventListener("pageshow", reload);
    };
  }, [initialUser]);
  if (!user) return <ProfileStatus error={Boolean(note)} />;
  const name = [user.first_name, user.last_name].join(" ").trim();
  const avatar = (
    <span className="avatar">
      {(user.first_name[0] || user.email[0]) + (user.last_name[0] || "")}
    </span>
  );
  async function submit(event, remove = false) {
    event.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (remove && values.email !== user.email) {
      N("Enter your account email to confirm.");
      return;
    }
    if (tab === 4) values.notifications = Boolean(values.notifications);
    B(true);
    N("");
    try {
      const r = await fetch(
        "/auth/profile",
        remove
          ? { method: "DELETE", headers: { "x-confirm-delete": "DELETE" } }
          : {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(values),
            },
      );
      if (r.status === 401) return location.replace("/login");
      if (!r.ok) {
        N(
          r.status === 403
            ? "Sign in again with Google before deleting your account."
            : r.status === 400
              ? "Check your name and phone number."
              : "Request failed. Please retry.",
        );
        return;
      }
      if (remove) return location.replace("/login");
      setUser(await r.json());
      N("Changes saved.");
    } catch {
      N("Request failed. Please retry.");
    } finally {
      B(false);
    }
  }
  const field = (key, label, auto, type = "text") => (
    <label>
      {label}
      <input
        type={type}
        autoComplete={auto}
        name={key}
        defaultValue={user[key]}
        maxLength={key === "address" ? 400 : 80}
        required={key === "first_name"}
        disabled={key === "email"}
        placeholder={key === "phone" ? "Add phone number" : ""}
      />
    </label>
  );
  function navigate(i) {
    if(i===2)return location.assign('/wishlist')
    const url=new URL(location.href)
    if(i===1)url.searchParams.set('orders','1')
    else url.searchParams.delete('orders')
    history.replaceState(history.state,'',url)
    T(i)
    N('')
    window.scrollTo(0,0)
  }
  const descriptions=['Contact details','Order history and tracking','Items saved for later','Default delivery address','Email preferences','Google sign-in and account controls']
  const logout = (
    <form action="/auth/logout" method="post">
      <button className="danger">{icon("out")} Sign out</button>
    </form>
  );
  return (
    <><StoreHeader/><AccountSeason><div className="account">
      <main>
        {tab===null?<div className="accountHub">
          <div className="member">
            {avatar}
            <div><h1>Hi, {user.first_name||name||'there'}</h1><p>{user.email}</p></div>
            {logout}
          </div>
          <h2>Shopping</h2>
          <div className="destinations">
            {[1,2,3].map(i=><button key={i} onClick={()=>navigate(i)}>
              {icon(icons[i])}<span><b>{labels[i]}</b><small>{descriptions[i]}</small></span><ChevronRight/>
            </button>)}
          </div>
          <div className="memberTools">
            <section><h2>Settings</h2>
              {[0,4,5].map(i=><button key={i} onClick={()=>navigate(i)}>
                {icon(icons[i])}<span><b>{labels[i]}</b><small>{descriptions[i]}</small></span><ChevronRight/>
              </button>)}
            </section>
            <section><h2>Support</h2>
              <a href="/shipping">Delivery information <ChevronRight/></a>
              <a href="/refund">Refunds &amp; returns <ChevronRight/></a>
              <a href="mailto:orders@getshopmix.com">Contact the store <ChevronRight/></a>
              {isAdmin&&<a href="/admin" className="studioLink"><PanelsTopLeft/> Admin Dashboard <ChevronRight/></a>}
            </section>
          </div>
        </div>:<div className="memberDetail">
          <button className="backMember" disabled={busy} onClick={()=>navigate(null)}><ArrowLeft/> My account</button>
          <section className="personal box">
            <h2>{labels[tab]}</h2>
            {tab === 0 && <p>Manage your name and contact details.</p>}
            {tab === 1 ? (
              <Orders />
            ) : tab === 5 ? (
              <>
                <p>Sign-in is managed by Google.</p>
                <a href="https://myaccount.google.com/security">
                  Google security settings →
                </a>
                {logout}
              </>
            ) : (
              <form key={tab + JSON.stringify(user)} onSubmit={submit}>
                {tab === 0 ? (
                  <>
                    {field("first_name", "First name", "given-name")}
                    {field("last_name", "Last name", "family-name")}
                    {field("email", "Email address", "email", "email")}
                    {field("phone", "Phone number", "tel", "tel")}
                  </>
                ) : tab === 3 ? (
                  field("address", "Delivery address", "street-address")
                ) : (
                  <label>
                    <input
                      name="notifications"
                      type="checkbox"
                      defaultChecked={user.notifications}
                    />{" "}
                    Email me about new deals
                  </label>
                )}
                <button disabled={busy}>
                  {busy ? "Saving…" : "Save changes"}
                </button>
              </form>
            )}
            <div role="status">{note}</div>
          </section>
          {tab===5&&<><section className="connected box">
            <h3>Connected account</h3>
            <div>
              <span className="avatar">G</span>
              <div>
                <strong>Google</strong>
                <br />
                {user.email}
              </div>
              <small>Connected</small>
            </div>
          </section>
          <section className="settings box">
            <h3>Account settings</h3>
            <p>Manage your privacy and account preferences.</p>
            <button
              className="danger"
              onClick={() => {
                N("");
                modal.current.showModal();
              }}
            >
              Delete account
            </button>
          </section></>}
        </div>}
      </main>
      <dialog ref={modal}>
        <h2>Delete account?</h2>
        <p>
          This permanently deletes your ShopMix account and profile. Your Google
          account will remain active.
        </p>
        <form onSubmit={(e) => submit(e, true)}>
          <label>
            Confirm your email
            <input type="email" name="email" required />
          </label>
          <button type="button" onClick={() => modal.current.close()}>
            Cancel
          </button>
          <button className="danger" disabled={busy}>
            Delete account
          </button>
        </form>
        <p role="alert">{note}</p>
        <a href="/auth/google">Sign in again with Google</a>
      </dialog>
    </div></AccountSeason><StoreFooter/></>
  );
}
