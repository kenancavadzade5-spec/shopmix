import {pageMetadata} from '../seo.mjs'
import "../account.css";
import AccountSeason from '../account-season'
import {Feature,StoreHeader,StoreFooter} from '../store-frame'
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
export const metadata=pageMetadata('/login')
export default async function Login({ searchParams }) {
  const params = await searchParams;
  const next = ["checkout", "payment", "cart", "admin", "feedback", "fulfillment"].includes(params.next) ? params.next : "";
  const jar = await cookies();
  if (
    !params.info &&
    !params.error &&
    jar.has(
      process.env.NODE_ENV === "development" ? "sm-access" : "__Host-sm-access",
    )
  )
    redirect(["feedback","fulfillment"].includes(next) ? "/admin?section="+next : next === "admin" ? "/admin" : next ? "/" + next + "?resume=1" : "/profile");
  return (
    <><StoreHeader account="/login"/><AccountSeason><main className="storeMain">
      <Feature image="036613ce6d4bc58a" tag="YOUR SHOPMIX" title="Welcome back.">
          <p>Sign in to see your saved pieces, delivery addresses and order history.</p>
          {params.error && (
            <div role="alert">
              Sign-in could not be completed. Please try again.
            </div>
          )}
          <a className="btn google" href={next ? "/auth/google?next=" + next : "/auth/google"}>
            <img src="/google.svg" alt="" /> Continue with Google
          </a>
          <p>
            New here? Your account is created automatically when you continue.
          </p>
          <small>By continuing, you agree to our <a href="/terms">Terms of Service</a> and <a href="/privacy">Privacy Policy</a>.</small>
          <a href="#help">Need help?</a>
      </Feature>

      <div className="signin">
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
    </div></main></AccountSeason><StoreFooter/></>
  );
}
