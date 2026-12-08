// Hinweis, wenn eine Funktion erst in einem höheren Paket enthalten ist
import { FEATURE_LABEL, has, minPlanFor, PLANS, type Feature } from '@/lib/plans';

export default function PlanGate({ shop, feature, children }: { shop: any; feature: Feature; children: React.ReactNode }) {
  if (has(shop, feature)) return <>{children}</>;
  return (
    <div className="panel stack" style={{ borderStyle: 'dashed' }}>
      <h3>{FEATURE_LABEL[feature]}</h3>
      <p className="muted">Enthalten ab dem Paket <b>{PLANS[minPlanFor(feature)].name}</b> ({PLANS[minPlanFor(feature)].price} €/Monat).</p>
      <p className="muted small">Unter „Paket & Abo“ kannst du jederzeit wechseln.</p>
    </div>
  );
}
