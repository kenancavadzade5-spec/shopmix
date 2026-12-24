"use client";
import { useState, useEffect, useRef } from "react";
import Orders from "./orders";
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
const icon = (name) => (
  <img className="glyph" alt="" src={"/" + name + ".svg"} />
);
export default function Account({ initialUser = null }) {
  const [user, setUser] = useState(initialUser),
    [isAdmin, setAdmin] = useState(initialUser?.isAdmin === true),
    [tab, T] = useState(0),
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
  const logout = (
    <form action="/auth/logout" method="post">
      <button className="danger">{icon("out")} Sign out</button>
    </form>
  );
  return (
    <div className="account">
      <aside>Big savings at ShopMix!　•　Fast delivery</aside>
      <header>
        <a className="logo" href="/">
          ShopMix.com
        </a>
        <form action="/" className="lookup">
          {icon("search")}
          <input
            name="q"
            aria-label="Search"
            placeholder="Search products, categories or brands..."
          />
        </form>
        <a href="/wishlist">{icon("heart")} Wishlist</a>
        <a href="/cart" aria-label="Cart">
          {icon("cart")}
          <span>Cart</span>
        </a>
        {avatar}
        <span>{user.first_name}</span>
      </header>
      <main>
        <div className="crumb">
          <a href="/">Home</a> / My account / {labels[tab]}
        </div>
        <h1>My account</h1>
        <div className="panes">
          <div className="accountSidebar">
            <div className="identity box">
              {avatar}
              <div>
                <h3>{name}</h3>
                {user.email}
                <small>Signed in with Google</small>
              </div>
            </div>
            <section className="options box">
              <h3>Account options</h3>
              {labels.map((label, i) => (
                <button
                  key={label}
                  aria-pressed={tab === i}
                  onClick={() => {
                    if (i === 2) return location.assign("/wishlist");
                    const url = new URL(location.href);
                    if (i === 1) url.searchParams.set("orders", "1");
                    else url.searchParams.delete("orders");
                    history.replaceState(history.state, "", url);
                    T(i);
                    N("");
                    window.scrollTo(0, 0);
                  }}
                >
                  {icon(icons[i])}
                  {label}
                </button>
              ))}
              {isAdmin && (
                <a className="adminDashboard" href="/admin">
                  {icon("shield")} Admin Dashboard
                </a>
              )}
              {logout}
            </section>
          </div>
          <section className="personal box">
            <h2>{tab === 0 ? "Personal information" : labels[tab]}</h2>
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
          <section className="connected box">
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
          </section>
        </div>
      </main>
      <footer>
        © ShopMix.com
        <div>
          <a href="/login?info=1#privacy">Privacy Policy</a>　·　
          <a href="/login?info=1#terms">Terms of Service</a>　·　
          <a href="/login?info=1#help">Help Center</a>
        </div>
      </footer>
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
    </div>
  );
}
