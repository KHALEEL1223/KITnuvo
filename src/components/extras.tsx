"use client";

// Panels that open over any page. They load a moment after it, so the page itself is ready sooner.
import { KitPanel } from "./assistant";
import { InstallHelp } from "./install";
import { PassAsker } from "./pass-ask";
import { Shelf } from "./shelf";
import { SmartDrop } from "./smart-drop";
import { Tour } from "./tour";
import { SendDialog } from "./send-dialog";

export default function Extras() {
  return (
    <>
      <SmartDrop />
      <InstallHelp />
      <Shelf />
      <KitPanel />
      <SendDialog />
      <PassAsker />
      <Tour />
    </>
  );
}
