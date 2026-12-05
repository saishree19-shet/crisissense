/**
 * Persistent emergency disclaimer banner displayed at the top of every page.
 */
export function EmergencyBanner() {
  return (
    <div
      role="region"
      aria-label="Emergency disclaimer"
      className="sticky top-0 z-50 w-full border-b border-amber-400/50 bg-amber-950 px-4 py-2 text-center text-sm font-medium text-amber-100 shadow-sm"
    >
      Decision-support prototype, not a real emergency service. In an emergency
      call 112.
    </div>
  );
}
