import "../account.css";
import Account from "./account";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
export const metadata = {
  title: "My account",
  robots: { index: false, follow: false },
};
export default async function Profile() {
  const jar = await cookies();
  const prefix = process.env.NODE_ENV === "development" ? "sm-" : "__Host-sm-";
  if (!jar.has(prefix + "access") && !jar.has(prefix + "refresh"))
    redirect("/login");
  return <Account />;
}
