'use client';

import { Segmented } from '@/components/ui/segmented';
import { InfoNote, InfoTip } from '@/components/ui/info-tip';

/** The on/off filter for the DCA bands, with the strategy explained in its tooltip. */
export function DcaBandsToggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Segmented
      label="Bandas DCA"
      value={value}
      onChange={onChange}
      options={[
        { value: false, label: 'Não' },
        { value: true, label: 'Sim' },
      ]}
      info={
        <InfoTip label="Sobre as bandas DCA" side="bottom" align="end">
          <p>
            Investir aos poucos com o peso do risco. Abaixo de 0,5 compras: 1x entre 0,4 e 0,5, até 5x entre 0 e 0,1. Acima de 0,5 vendes: y entre 0,5 e 0,6, até
            5y entre 0,9 e 1.
          </p>
          <p>y = o que tens ÷ 15, porque 1 + 2 + 3 + 4 + 5 = 15: vender em todas as bandas esvazia a posição.</p>
          <InfoNote>Uma regra de exemplo, não aconselhamento financeiro.</InfoNote>
        </InfoTip>
      }
    />
  );
}
