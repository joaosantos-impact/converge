import { IntegrationIcon, hasIcon } from '@/components/IntegrationIcons';
import type { Integration } from '@/lib/integrations';

export function ExchangeLogo({ integration, size = 36 }: { integration: Integration; size?: number }) {
  if (hasIcon(integration.id)) {
    return (
      <span className="shrink-0" style={{ width: size, height: size }}>
        <IntegrationIcon id={integration.id} size={size} />
      </span>
    );
  }
  return (
    <span className="flex shrink-0 items-center justify-center rounded-md text-sm font-bold text-white" style={{ width: size, height: size, backgroundColor: integration.color }}>
      {integration.letter}
    </span>
  );
}
