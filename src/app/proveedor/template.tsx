import { PlantillaPestanas } from "../plantilla-pestanas";

export default function Plantilla({ children }: { children: React.ReactNode }) {
  return <PlantillaPestanas className="space-y-4">{children}</PlantillaPestanas>;
}
