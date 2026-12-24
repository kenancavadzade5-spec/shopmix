import {pageMetadata} from '../seo.mjs'
import "../account.css";
import Account from "./account";
import { Suspense } from "react";
import ProfileStatus from "./status";
import { readProfile } from "./read.mjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
export const metadata=pageMetadata('/profile')
export default async function Profile() {
  const jar = await cookies();
  const prefix = process.env.NODE_ENV === "development" ? "sm-" : "__Host-sm-";
  if (!jar.has(prefix + "access") && !jar.has(prefix + "refresh"))
    redirect("/login");
  return (
    <Suspense fallback={<ProfileStatus />}>
      <ProfileData access={jar.get(prefix + "access")?.value} />
    </Suspense>
  );
}

async function ProfileData({ access }) {
  const profile = await readProfile(access);
  if (profile.ok) return <Account initialUser={await profile.json()} />;
  // Only the route handler can rotate cookies or initialize a missing profile.
  if (profile.status === 401 || profile.status === 404) return <Account />;
  return <ProfileStatus error />;
}
