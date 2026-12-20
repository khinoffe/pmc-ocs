export default function Loading() {
  return (
    <main className="academy-loading academy-route-loading" role="status" aria-live="polite" aria-label="Loading PMC Officer Candidate School">
      <div className="academy-loader-halo" />
      <div className="academy-loader-content">
        <div className="academy-loader-crest-wrap"><img src="/assets/ocs-crest.webp" alt="" className="academy-loader-crest" /><span className="academy-loader-orbit" /></div>
        <p className="academy-loader-overline">PHILIPPINE MARINE CORPS</p>
        <h1>Officer Candidate School</h1>
        <p className="academy-loader-caption">Preparing your academy workspace</p>
        <div className="academy-loader-track"><span /></div>
        <span className="academy-loader-foot">HONOR · DUTY · LEADERSHIP</span>
      </div>
    </main>
  );
}
