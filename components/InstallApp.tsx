"use client";

import { promptInstall, useInstallWay } from "@/lib/pwa";
import { useToast } from "@/lib/toast-context";
import { Icon } from "./ui/icons";
import { Modal } from "./ui/Modal";

/** Asks the browser to install, and says where the app went if it did. */
export function useInstall() {
  const { showToast } = useToast();
  return () =>
    void promptInstall().then((installed) => {
      if (installed) showToast({ message: "Ynotlist is installed. Open it from your home screen or apps." });
    });
}

/** iPhones and iPads install from the Share menu: no button can do it for you. */
export function IosSteps() {
  return (
    <ol className="flex flex-col gap-3 text-sm">
      <li className="flex gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-raised text-link">
          <Icon name="share" className="h-4.5 w-4.5" />
        </span>
        <span>
          <span className="font-bold">Tap Share</span>
          <span className="block text-muted">In Safari it can be under the ••• button.</span>
        </span>
      </li>
      <li className="flex gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-raised text-link">
          <Icon name="addSquare" className="h-4.5 w-4.5" />
        </span>
        <span>
          <span className="font-bold">Tap Add to Home Screen</span>
          <span className="block text-muted">Scroll down the list if you don&apos;t see it, then tap Add.</span>
        </span>
      </li>
    </ol>
  );
}

export function IosStepsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      title="Install Ynotlist"
      description="Put it on your home screen, and it opens full screen like an app."
      width="sm:max-w-sm"
      onClose={onClose}
      footer={(close) => (
        <div className="flex justify-end">
          <button type="button" onClick={close} className="btn btn-primary">
            Done
          </button>
        </div>
      )}
    >
      <IosSteps />
    </Modal>
  );
}

/** For Settings. Nothing once it's installed, or where the browser can't install it. */
export function InstallSettings() {
  const way = useInstallWay();
  const install = useInstall();
  if (!way) return null;
  return (
    <section aria-labelledby="install" className="border-t border-line pt-6">
      <h2 id="install" className="text-sm font-semibold">
        App
      </h2>
      <p className="mt-1 text-sm text-muted">
        Install Ynotlist to open it from your home screen, full screen and faster, without the browser around it.
      </p>
      {way === "prompt" ? (
        <button type="button" onClick={install} className="btn btn-quiet mt-3">
          <Icon name="install" className="h-4 w-4" />
          Install app
        </button>
      ) : (
        <div className="mt-3">
          <IosSteps />
        </div>
      )}
    </section>
  );
}
