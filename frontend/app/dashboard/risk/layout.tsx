import type { ReactNode } from 'react';
import { PageInfo } from '@/components/layout/page-info';
import { InfoNote } from '@/components/ui/info-tip';
import { SubNav } from '@/components/layout/sub-nav';

const SECTIONS = [
  { href: '/dashboard/risk', label: 'Resumo' },
  { href: '/dashboard/risk/historico', label: 'Histórico' },
];

export default function RiskLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <PageInfo>
        <p>
          Cada indicador põe o valor de hoje numa escala de 0 (perto dos fundos históricos) a 1 (perto dos topos). A média de cada categoria usa só os
          indicadores que contam; o risco agregado é a média das categorias. Preço e on-chain são obrigatórios; o social entra quando existe (desde 2018).
        </p>
        <InfoNote>
          As bandas de cada indicador são ajustadas a todo o histórico disponível, por isso o risco de datas passadas é uma leitura retrospetiva, não o valor
          que se veria na altura. Informação de mercado, não aconselhamento financeiro.
        </InfoNote>
      </PageInfo>
      <SubNav items={SECTIONS} />
      {children}
    </div>
  );
}
