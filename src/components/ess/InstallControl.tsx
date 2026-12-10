import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};
export function InstallControl() {
  const [event, setEvent] = useState<InstallEvent | null>(null);
  useEffect(() => {
    const handle = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
    };
    window.addEventListener("beforeinstallprompt", handle);
    return () => window.removeEventListener("beforeinstallprompt", handle);
  }, []);
  return (
    <Button
      variant="outline"
      className="w-full"
      onClick={async () => {
        if (event) {
          await event.prompt();
          await event.userChoice;
          setEvent(null);
        } else
          toast.info(
            "Open the published app in your browser and choose Add to Home Screen. On iPhone, use Share → Add to Home Screen.",
          );
      }}
    >
      <Download />
      Install Pinyx ESS
    </Button>
  );
}
