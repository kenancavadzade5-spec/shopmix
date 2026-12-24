import {pageMetadata} from '../seo.mjs'
import "../account.css";
import Image from "next/image";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
export const metadata=pageMetadata('/login')
export default async function Login({ searchParams }) {
  const params = await searchParams;
  const next = ["checkout", "payment", "cart", "admin"].includes(params.next) ? params.next : "";
  const jar = await cookies();
  if (
    !params.info &&
    !params.error &&
    jar.has(
      process.env.NODE_ENV === "development" ? "sm-access" : "__Host-sm-access",
    )
  )
    redirect(next === "admin" ? "/admin" : next ? "/" + next + "?resume=1" : "/profile");
  return (
    <div className="signin">
      <header>
        <a href="/" className="logo">
          ShopMix.com
        </a>
        <a href="#help">Need help?</a>
        <a href="/">Back to shop →</a>
      </header>
      <div className="split">
        <section className="promo">
          <b>SHOP SMARTER WITH SHOPMIX</b>
          <h1>
            Your favorite products,
            <br />
            all in one place.
          </h1>
          <p>
            Discover great deals, save your favorites and track every order.
          </p>
          <Image
            preload
            fetchPriority="high"
            sizes="(max-width: 900px) calc(100vw - 32px), calc(50vw - 88px)"
            src="/036613ce6d4bc58a.png"
            width={632}
            height={335}
            alt="ShopMix product collection"
          />
          <b>Secure payment　　 Fast delivery　　 Easy returns</b>
        </section>
        <section className="welcome">
          <h2>Welcome to ShopMix</h2>
          <p>Sign in or create your account with Google.</p>
          {params.error && (
            <div role="alert">
              Sign-in could not be completed. Please try again.
            </div>
          )}
          <a className="google" href={next ? "/auth/google?next=" + next : "/auth/google"}>
            <img src="/google.svg" alt="" /> Continue with Google
          </a>
          <p>
            New here? Your account is created automatically when you continue.
          </p>
          <div>By continuing, you agree to our</div>
          <div>
            <a href="/terms">Terms of Service</a> ・{" "}
            <a href="/privacy">Privacy Policy</a>
          </div>
          <a href="/">← Back to shopping</a>
        </section>
      </div>
      <footer>
        © ShopMix.com　
        <div>
          <a href="/privacy">Privacy Policy</a>　·　
          <a href="/terms">Terms of Service</a>　·　
          <a href="#help">Help Center</a>
        </div>
      </footer>
      <section className="notice" id="help">
        Choose Continue with Google and select your account. If sign-in is
        cancelled, return here to retry.<a href="#">Close</a>
      </section>
      <section className="notice" id="privacy">
        Signing in shares your Google name and email with ShopMix. Optional
        phone and address details are stored in your profile. Session cookies
        keep you signed in. You can delete your ShopMix account in Account
        settings.<a href="#">Close</a>
      </section>
      <section className="notice" id="terms">
        Use your own Google account to manage your ShopMix profile. Sign out on
        shared devices. Deleting your ShopMix account removes your profile and
        saved contact information.<a href="#">Close</a>
      </section>
    </div>
  );
}
