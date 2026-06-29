import React from 'react';
import { Link } from 'react-router-dom';
import logo from '../../assets/logo.png';

type AuthBrandPanelProps = {
  eyebrow: string;
  title: string;
  description: string;
};

const featureItems = [
  {
    title: 'AI Email Pipeline',
    desc: 'Automatically detect and process RFQs from your inbox.',
  },
  {
    title: 'Smart Quotations',
    desc: 'Generate professional quotes with less manual work.',
  },
  {
    title: 'Complete Visibility',
    desc: 'Track inbox, products, and operations in one place.',
  },
];

const AuthBrandPanel: React.FC<AuthBrandPanelProps> = ({ eyebrow, title, description }) => (
  <div className="hidden w-1/2 flex-col justify-between p-12 text-white md:flex" style={{ background: 'linear-gradient(135deg, var(--palette-deep-space) 0%, #003459 52%, #00171f 100%)' }}>
    <div className="space-y-8">
      <Link to="/" className="inline-flex w-full justify-start hover:opacity-90 transition-opacity">
        <div className="flex h-12 w-fit items-center justify-center rounded-2xl border border-white/20 bg-white px-5 shadow-[0_16px_40px_rgba(0,0,0,0.18)]">
          <img src={logo} alt="QuotebotERP" className="max-h-8 w-auto object-contain" />
        </div>
      </Link>

      <div className="max-w-xl space-y-4">
        <p className="text-[12px] font-bold uppercase tracking-[0.35em] text-[var(--palette-fresh-sky)]">{eyebrow}</p>
        <h2 className="text-4xl font-black leading-tight lg:text-5xl">{title}</h2>
        <p className="max-w-lg text-[15px] leading-7 text-white/72">{description}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {featureItems.map((item) => (
          <div key={item.title} className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
            <p className="text-sm font-semibold text-white">{item.title}</p>
            <p className="mt-1 text-[12px] leading-5 text-white/65">{item.desc}</p>
          </div>
        ))}
      </div>
    </div>

    <div className="text-sm text-white/45">
      &copy; {new Date().getFullYear()} QuotebotERP. All rights reserved.
    </div>
  </div>
);

export default AuthBrandPanel;