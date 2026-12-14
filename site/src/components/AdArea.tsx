import { AdSlot } from '@chirag127/ads';

/** One in-page ad below the tool. Never inside AI output panels. Renders nothing when ads are not configured. */
export default function AdArea() {
  return <AdSlot slot={import.meta.env.PUBLIC_ADSENSE_SLOT_INPAGE ?? ''} />;
}
