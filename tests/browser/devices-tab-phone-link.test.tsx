import type { DeviceInvite, DeviceInviteRequest } from "@shared/devices";
import * as m from "@shared/i18n/messages.generated";
import { expect, test } from "vitest";
import { userEvent } from "vitest/browser";
import { PANEL_WORDS } from "../../src/renderer/src/settings/devicesWords";
import { fakeBridge } from "./bridge";
import { ADDRESSES, button, gone, openDevices, shown, unansweredOf } from "./devicesTab";
import { freshHome } from "./freshHome";
import { openSize, openWindow } from "./window";

/**
 * PENN-44, "a link Penny has no page for is removed": no store lists Penny's
 * phone app, so + A phone never leads to Infinitary's App Store page. It makes
 * the link at once, with no step to get the app. The two steps a listed app
 * brings back are devices-tab-links.test.tsx's.
 */

const LINK = `infinitary://join?as=mac&at=192.168.1.20%3A47623&key=${"K".repeat(43)}&code=${"1".repeat(43)}`;

test("+ A phone makes its link at once and names no store", async () => {
  const bridge = fakeBridge(freshHome());
  bridge.answer("inf:devices:list", []);
  bridge.answer("inf:devices:addresses", ADDRESSES);
  bridge.answer("inf:devices:sign-ins", []);
  bridge.answer("inf:devices:stop", { ok: true });
  bridge.answer(
    "inf:devices:invite",
    (request: DeviceInviteRequest): DeviceInvite => ({
      id: "link-1",
      link: LINK,
      kind: request.kind,
      expiresAt: Date.now() + 30 * 60_000,
    }),
  );
  await openSize();
  await openWindow(bridge);
  const devices = await openDevices();

  await userEvent.click(devices.querySelector('[data-device-add="phone"]') as HTMLElement);
  const panel = await shown('[data-panel-state="open"]');

  expect(bridge.requests("inf:devices:invite")).toEqual([[{ kind: "mac", phone: true }]]);
  expect(panel.querySelector("[data-device-link]")?.textContent).toBe(LINK);
  expect(panel.querySelectorAll("[data-phone-code]")).toHaveLength(1);
  expect(panel.querySelector("[data-phone-code]")?.getAttribute("aria-label")).toBe(
    m.settingsDevicesPhoneCodeLabel(),
  );
  expect(document.querySelector("[data-phone-steps]")).toBeNull();
  // The press leaves focus on the panel's first step, so Return copies the link.
  await expect.poll(() => document.activeElement).toBe(button(panel, PANEL_WORDS.phone.copy));

  await userEvent.click(button(panel, "Stop it"));
  await gone("[data-panel-state]");
  expect(bridge.requests("inf:devices:stop")).toEqual([["link-1"]]);
  expect(unansweredOf(bridge)).toEqual([]);
});
