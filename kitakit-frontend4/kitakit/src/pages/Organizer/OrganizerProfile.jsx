import { useEffect, useState } from "react";
import CountrySelect from "../../components/CountrySelect";
import { apiRequest, updateSessionUser } from "../../lib/api";
import countries from "../../data/countries.json";
import "./OrganizerProfile.css";

export default function OrganizerProfile() {
  const [account, setAccount] = useState(null);
  const [country, setCountry] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    apiRequest("/auth/me", {auth: true, signal: controller.signal}).then(data => {
      if (controller.signal.aborted) return;
      if (data?.user_type !== "organizer") throw new Error("Sign in with an organizer account to edit this profile.");
      setAccount(data.user);
      // Older inferred countries need an explicit selection; do not pre-confirm them.
      setCountry(data.user.country_confirmed_at && countries.some(c => c.name === data.user.country) ? data.user.country : "");
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [revision]);
  async function save(event) {
    event.preventDefault();
    if (busy || !country) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const data = await apiRequest("/auth/me", {method: "PUT", auth: true, body: {country}});
      if (!data?.user?.country_confirmed_at || data.user.country !== country) throw new Error("The server did not confirm the country change.");
      setAccount(data.user); updateSessionUser(data.user);
      setNotice("Profile country saved. The admin map will update when its workspace refreshes.");
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <section className="kit-profile">
    <h1>My profile</h1><p>Help organizers and administrators understand where our community is based.</p>
    {loading ? <p role="status">Loading your profile…</p> : <>
      {error && <p role="alert">{error}</p>}
      {!account ? <button onClick={() => {setLoading(true); setError(""); setRevision(n => n + 1);}}>Retry</button> : <>
        <dl><dt>Name</dt><dd>{account.name}</dd><dt>Email</dt><dd>{account.email}</dd></dl>
        {!account.country_confirmed_at && <p className="kit-profile-notice">Your country is not confirmed yet. Select it below to appear in the admin’s country distribution.</p>}
        <form onSubmit={save}>
          <CountrySelect value={country} onChange={event => {setCountry(event.target.value); setNotice("");}} disabled={busy} />
          <button type="submit" disabled={busy || !country}>{busy ? "Saving…" : "Save profile country"}</button>
        </form>
        {notice && <p role="status">{notice}</p>}
      </>}
    </>}
  </section>;
}
