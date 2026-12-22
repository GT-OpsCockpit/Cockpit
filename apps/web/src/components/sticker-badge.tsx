/** The sticker of an Event booking, in Cockpit's gold (docs/feature-requests/event-sticker.md). */
export function StickerBadge({ sticker }: { sticker: string }) {
  return (
    <span aria-label={`Sticker ${sticker}`} className="shrink-0 rounded border border-[#dfbd69] bg-[#fbf6e8] px-1.5 font-semibold text-[#5a4510]">
      {sticker}
    </span>
  )
}
