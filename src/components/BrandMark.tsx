import React, { useState } from 'react';

interface BrandMarkProps {
  variant?: 'icon' | 'full';
  className?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  variant = 'icon',
  className = 'h-9 w-9',
}) => {
  const [failed, setFailed] = useState(false);

  const src =
    variant === 'full'
      ? '/assets/aistudio/Cris_Control__Salud_y_Medicamentos_20a05a57.png'
      : '/assets/aistudio/Gafas_azules_con_s_mbolo_m_dico_d207213b.png';

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl bg-[#EAF3FF] text-[#2478D4] font-bold ${className}`}
        aria-label="Cris Control Medicamentos"
      >
        CC
      </div>
    );
  }

  return (
    <img
      src={src}
      alt="Cris Control Medicamentos"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-contain select-none ${className}`}
    />
  );
};
