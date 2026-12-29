import {StoreHeader} from '../store-frame'
import AccountSeason from '../account-season'

export default function ProfileStatus({error = false}) {
  return (
    <div className="account">
      <StoreHeader/>
      <AccountSeason><main className="profileStatus">
        <h1>My account</h1>
        <section className="box" role={error ? "alert" : "status"}>
          {error ? <>
            <p>Unable to load your profile.</p>
            <a href="/profile">Try again</a> · <a href="/auth/google">Sign in again</a>
          </> : <>
            <p>Loading your profile…</p>
            <div className="profilePlaceholder" aria-hidden="true" />
          </>}
        </section>
      </main></AccountSeason>
    </div>
  );
}
