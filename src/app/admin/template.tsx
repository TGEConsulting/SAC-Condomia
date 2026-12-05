import { PlantillaPestanas } from "../plantilla-pestanas";

export default function Plantilla({ children }: { children: React.ReactNode }) {
  return <PlantillaPestanas>{children}</PlantillaPestanas>;
}
