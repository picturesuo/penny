import { LINK_SAY } from "./devices";

/** The device-invite card for a phone: the code to scan in the app. */
export function phoneOffer(name: string | null) {
  return {
    cardId: "app-device-invite",
    title: name ? `Connect your ${name}` : "Connect your phone",
    paragraphs: [
      LINK_SAY.phone[0],
      "Open Devices here. It shows a code to scan inside Infinitary on your phone. That link works once, for ten minutes. Only your click can make it, so I never see it.",
    ],
    label: "Show the code",
    decline: "Not now",
    arrival: { phone: true as const },
  };
}
