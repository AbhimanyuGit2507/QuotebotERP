import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CompanySettings, useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../services/api';
import logo from '../../assets/logo.png';

const ONBOARDING_KEY = 'onboarding_complete';

type OnboardingStep = 'intro' | 'company' | 'legal' | 'integrations' | 'done';

type CompanyForm = {
  displayName: string;
  legalName: string;
  tradingName: string;
  email: string;
  phone: string;
  website: string;
  gstin: string;
  pan: string;
  city: string;
  state: string;
  country: string;
  pincode: string;
  currency: string;
  logoUrl: string;
};

type EmailAccount = {
  id: string;
  email_address: string;
  provider: string;
  is_active: boolean;
};

type WhatsAppAccount = {
  id: string;
  client_type: 'baileys' | 'meta';
  phone_number?: string;
  meta_phone_number_id?: string;
  is_active: boolean;
};

const LEGAL_TEXT = [
  'Terms of Service',
  '1. This onboarding collects business profile data so QuotebotERP can generate documents, identify your company, and connect communication channels.',
  '2. You are responsible for the accuracy of the company information you submit, including company name, legal name, phone number, tax identifiers, and contact email.',
  '3. QuotebotERP may process inbox, WhatsApp, RFQ, quotation, invoice, and purchase-order metadata to provide automation features you enable.',
  '4. You must only connect email and WhatsApp accounts that you are authorized to access and process.',
  '5. Automated extraction and AI suggestions are assistive. You remain responsible for reviewing business-critical records before sending or committing them.',
  'Privacy Policy',
  '1. We collect the data you enter in onboarding, plus integration metadata required to connect Gmail, Outlook, and WhatsApp.',
  '2. Connected message content may be processed to detect RFQs, purchase orders, quotations, invoices, and related business events.',
  '3. We may store audit logs, processing results, and configuration data for service continuity, debugging, and operational reporting.',
  '4. Access is restricted to authenticated users in your tenant and to system operators who need it to maintain the service.',
  '5. Replace this placeholder text with your final legal terms, privacy disclosures, retention policy, and jurisdiction-specific notices before production launch.',
].join('\n\n');

const introSlides = [
  { icon: 'all_inbox', title: 'Inbox', copy: 'Review RFQs, messages, and automation events from one clean entry point.' },
  { icon: 'package_2', title: 'Products', copy: 'Keep your catalog ready so quotations and purchase workflows stay consistent.' },
  { icon: 'support_agent', title: 'Setup help', copy: 'Use guided setup for email, WhatsApp, and the other essentials first.' },
];

const buildCompanyForm = (settings: CompanySettings, fallbackName: string): CompanyForm => {
  const profile = settings.profile;

  return {
    displayName: settings.displayName || profile?.displayName || fallbackName,
    legalName: profile?.legalName || fallbackName,
    tradingName: profile?.tradingName || '',
    email: profile?.email || '',
    phone: profile?.phone || '',
    website: profile?.website || '',
    gstin: profile?.gstin || '',
    pan: profile?.pan || '',
    city: profile?.city || '',
    state: profile?.state || '',
    country: profile?.country || 'India',
    pincode: profile?.pincode || '',
    currency: settings.currency || 'INR',
    logoUrl: settings.logoUrl || '',
  };
};

const OnboardingManager: React.FC = () => {
  const { companySettings, updateCompanySettings, user } = useApp();
  const { setSession } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<OnboardingStep>('intro');
  const [tourIndex, setTourIndex] = useState(0);
  const [joinCode, setJoinCode] = useState('');
  const [joinLoading, setJoinLoading] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const [companyForm, setCompanyForm] = useState<CompanyForm>(() =>
    buildCompanyForm(companySettings, user?.company_name || 'Quotebot'),
  );
  const [companyError, setCompanyError] = useState<string | null>(null);
  const [savingCompany, setSavingCompany] = useState(false);

  const [legalAccepted, setLegalAccepted] = useState(false);
  const [legalScrolledToEnd, setLegalScrolledToEnd] = useState(false);

  const [emailAccounts, setEmailAccounts] = useState<EmailAccount[]>([]);
  const [whatsAppAccounts, setWhatsAppAccounts] = useState<WhatsAppAccount[]>([]);
  const [emailNotice, setEmailNotice] = useState<string | null>(null);
  const [whatsAppNotice, setWhatsAppNotice] = useState<string | null>(null);
  const [emailLoading, setEmailLoading] = useState(false);
  const [whatsAppLoading, setWhatsAppLoading] = useState(false);
  const [gmailConnecting, setGmailConnecting] = useState(false);
  const [outlookConnecting, setOutlookConnecting] = useState(false);
  const [metaConnecting, setMetaConnecting] = useState(false);
  const [baileysConnecting, setBaileysConnecting] = useState(false);
  const [baileysAccountId, setBaileysAccountId] = useState<string | null>(null);
  const [baileysQr, setBaileysQr] = useState<string | null>(null);
  const [baileysStatus, setBaileysStatus] = useState('idle');

  const qrTimerRef = useRef<number | null>(null);

  const stepOrder: OnboardingStep[] = ['intro', 'company', 'legal', 'integrations', 'done'];
  const currentIndex = stepOrder.indexOf(step);

  useEffect(() => {
    setCompanyForm(buildCompanyForm(companySettings, user?.company_name || 'Quotebot'));
  }, [companySettings, user?.company_name]);

  useEffect(() => {
    if (step !== 'integrations') {
      return;
    }

    const loadAccounts = async () => {
      try {
        setEmailLoading(true);
        const emailResult = await apiRequest<EmailAccount[]>('/email-integrations');
        setEmailAccounts(Array.isArray(emailResult) ? emailResult : []);
      } catch {
        setEmailAccounts([]);
      } finally {
        setEmailLoading(false);
      }

      try {
        setWhatsAppLoading(true);
        const whatsAppResult = await apiRequest<WhatsAppAccount[]>('/whatsapp/meta/accounts');
        setWhatsAppAccounts(Array.isArray(whatsAppResult) ? whatsAppResult : []);
      } catch {
        setWhatsAppAccounts([]);
      } finally {
        setWhatsAppLoading(false);
      }
    };

    void loadAccounts();
  }, [step]);

  useEffect(() => {
    return () => {
      if (qrTimerRef.current) {
        window.clearTimeout(qrTimerRef.current);
      }
    };
  }, []);

  const finishOnboarding = () => {
    localStorage.setItem(ONBOARDING_KEY, 'true');
    navigate('/dashboard', { replace: true });
  };

  const handleJoinWorkspace = async () => {
    const code = joinCode.trim();
    if (!code) {
      setJoinError('Enter a workspace code to join an existing team.');
      return;
    }

    setJoinLoading(true);
    setJoinError(null);

    try {
      const response = await apiRequest<{ user: typeof user }>('/auth/join-workspace', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });

      if (response?.user) {
        setSession({ user: response.user });
      }

      finishOnboarding();
    } catch (error) {
      setJoinError(error instanceof Error ? error.message : 'Could not join the workspace.');
    } finally {
      setJoinLoading(false);
    }
  };

  const handleCompanyContinue = async () => {
    const required = [companyForm.displayName, companyForm.legalName, companyForm.email, companyForm.phone].map((value) => String(value || '').trim());

    if (required.some((value) => !value)) {
      setCompanyError('Please fill the company name, legal name, email, and phone number before continuing.');
      return;
    }

    setSavingCompany(true);
    setCompanyError(null);

    try {
      await updateCompanySettings({
        currency: companyForm.currency,
        logoUrl: companyForm.logoUrl,
        profile: {
          displayName: companyForm.displayName,
          legalName: companyForm.legalName,
          tradingName: companyForm.tradingName,
          email: companyForm.email,
          phone: companyForm.phone,
          website: companyForm.website,
          gstin: companyForm.gstin,
          pan: companyForm.pan,
          addressLine1: '',
          addressLine2: '',
          city: companyForm.city,
          state: companyForm.state,
          country: companyForm.country,
          pincode: companyForm.pincode,
          invoicePrefix: 'INV',
          fiscalYearStart: 'April',
          bankName: '',
          bankAccountName: '',
          bankAccountNumber: '',
          bankIfsc: '',
        },
      });
      setStep('legal');
    } catch (error) {
      setCompanyError(error instanceof Error ? error.message : 'Could not save company profile.');
    } finally {
      setSavingCompany(false);
    }
  };

  const pollBaileysQr = async (accountId: string) => {
    try {
      const result = await apiRequest<{ qr: string | null; status: string }>(`/whatsapp/baileys/qr/${accountId}`);
      setBaileysStatus(result.status);
      if (result.qr) {
        setBaileysQr(result.qr);
      }

      if (result.status === 'connected') {
        setWhatsAppNotice('WhatsApp connected successfully.');
        setBaileysConnecting(false);
        setBaileysAccountId(null);
        setBaileysQr(null);
        setStep('done');
        return;
      }

      qrTimerRef.current = window.setTimeout(() => {
        void pollBaileysQr(accountId);
      }, 2000);
    } catch (error) {
      setBaileysStatus('failed');
      setWhatsAppNotice(error instanceof Error ? error.message : 'Could not load the WhatsApp QR code.');
      setBaileysConnecting(false);
    }
  };

  const handleConnectGmail = async () => {
    try {
      setGmailConnecting(true);
      const { authorizationUrl } = await apiRequest<{ authorizationUrl: string }>('/email-integrations/oauth/authorize', {
        method: 'POST',
      });
      window.open(authorizationUrl, 'gmail-oauth-popup', 'width=520,height=720,noopener=no,noreferrer=no,scrollbars=yes,resizable=yes')?.focus();
      setEmailNotice('Complete Gmail sign-in in the popup window.');
    } catch (error) {
      setEmailNotice(error instanceof Error ? error.message : 'Gmail connection failed.');
    } finally {
      setGmailConnecting(false);
    }
  };

  const handleConnectOutlook = async () => {
    try {
      setOutlookConnecting(true);
      const { url } = await apiRequest<{ url: string }>('/email/outlook/auth');
      window.open(url, 'outlook-oauth-popup', 'width=520,height=720,noopener=no,noreferrer=no,scrollbars=yes,resizable=yes')?.focus();
      setEmailNotice('Complete Outlook sign-in in the popup window.');
    } catch (error) {
      setEmailNotice(error instanceof Error ? error.message : 'Outlook connection failed.');
    } finally {
      setOutlookConnecting(false);
    }
  };

  const handleConnectMetaWhatsapp = async () => {
    try {
      setMetaConnecting(true);
      const { url } = await apiRequest<{ url: string }>('/whatsapp/meta/auth');
      window.open(url, 'meta-whatsapp-oauth', 'width=520,height=720,noopener=no,noreferrer=no,scrollbars=yes,resizable=yes')?.focus();
      setWhatsAppNotice('Complete Meta WhatsApp authorization in the popup window.');
    } catch (error) {
      setWhatsAppNotice(error instanceof Error ? error.message : 'Meta WhatsApp connection failed.');
    } finally {
      setMetaConnecting(false);
    }
  };

  const handleConnectBaileys = async () => {
    try {
      setBaileysConnecting(true);
      setBaileysStatus('connecting');
      setBaileysQr(null);

      const result = await apiRequest<{ accountId: string }>('/whatsapp/baileys/connect', { method: 'POST' });
      setBaileysAccountId(result.accountId);
      await pollBaileysQr(result.accountId);
    } catch (error) {
      setBaileysConnecting(false);
      setBaileysStatus('failed');
      setWhatsAppNotice(error instanceof Error ? error.message : 'Baileys connection failed.');
    }
  };

  const connectedEmailCount = emailAccounts.filter((account) => account.is_active).length;
  const connectedWhatsAppCount = whatsAppAccounts.filter((account) => account.is_active).length;

  const renderIntro = () => (
    <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
      <section className="relative overflow-hidden rounded-[28px] border border-[rgba(0,52,89,0.1)] bg-[linear-gradient(135deg,rgba(0,52,89,0.98),rgba(0,126,167,0.92))] p-7 text-white shadow-lg md:p-10">
        <div className="absolute inset-0 opacity-[0.12]" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '28px 28px' }} />
        <div className="relative space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.3em] text-[var(--palette-fresh-sky)] backdrop-blur-sm">
            First-time setup
          </div>
          <div className="max-w-2xl space-y-4">
            <h3 className="text-4xl font-black leading-tight md:text-5xl">A calmer way to start with QuotebotERP</h3>
            <p className="max-w-xl text-[15px] leading-7 text-white/75">
              Explore the main product areas first, then either create your own workspace or join an existing team console with a code.
            </p>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {introSlides.map((slide, index) => {
              const active = index === tourIndex;
              return (
                <button
                  key={slide.title}
                  type="button"
                  onClick={() => setTourIndex(index)}
                  className={`rounded-2xl border p-4 text-left transition-all ${active ? 'border-white/35 bg-white/15 shadow-lg' : 'border-white/10 bg-white/5 hover:bg-white/10'}`}
                >
                  <span className="material-symbols-outlined text-[24px] text-[var(--palette-fresh-sky)]">{slide.icon}</span>
                  <h4 className="mt-3 text-sm font-bold text-white">{slide.title}</h4>
                  <p className="mt-1 text-[12px] leading-5 text-white/68">{slide.copy}</p>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 pt-1">
            {introSlides.map((slide, index) => (
              <span key={slide.title} className={`h-2 rounded-full transition-all ${index === tourIndex ? 'w-8 bg-[var(--palette-fresh-sky)]' : 'w-2 bg-white/25'}`} />
            ))}
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              onClick={() => setStep('company')}
              className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-[var(--palette-deep-space)] transition-all hover:scale-[1.01]"
            >
              Start setup
            </button>
            <button
              onClick={finishOnboarding}
              className="rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-white/10"
            >
              Skip for now
            </button>
          </div>
        </div>
      </section>

      <aside className="space-y-4 rounded-[28px] border border-[rgba(0,52,89,0.1)] bg-[rgba(0,52,89,0.03)] p-6 md:p-8">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.3em] text-[var(--palette-cerulean)]">Join team console</p>
          <h4 className="mt-2 text-2xl font-black" style={{ color: 'var(--palette-deep-space)' }}>Have a code from your admin?</h4>
          <p className="mt-2 text-[13px] leading-6" style={{ color: 'rgba(0,23,31,0.58)' }}>
            Enter the workspace code to join an existing team console immediately. If you don&apos;t have a code, continue with your own workspace setup.
          </p>
        </div>

        <div className="space-y-3 rounded-3xl border border-[rgba(0,52,89,0.12)] bg-white p-5 shadow-sm">
          <label className="block text-sm font-semibold" style={{ color: 'var(--palette-deep-space)' }}>Workspace code</label>
          <input
            value={joinCode}
            onChange={(event) => setJoinCode(event.target.value)}
            placeholder="Enter team code"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none transition focus:border-[var(--palette-cerulean)] focus:ring-2 focus:ring-[var(--palette-fresh-sky)]/20"
          />
          {joinError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {joinError}
            </div>
          )}
          <button
            onClick={() => void handleJoinWorkspace()}
            disabled={joinLoading}
            className="w-full rounded-xl bg-[var(--palette-deep-space)] px-4 py-3 text-sm font-bold text-white transition-all hover:opacity-95 disabled:opacity-50"
          >
            {joinLoading ? 'Joining...' : 'Join team console'}
          </button>
          <p className="text-[11px] leading-5" style={{ color: 'rgba(0,23,31,0.48)' }}>
            This skips workspace setup and sends you straight into the team account.
          </p>
        </div>
      </aside>
    </div>
  );

  const renderCompany = () => (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="text-center max-w-2xl mx-auto">
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4" style={{ background: 'rgba(0,126,167,0.1)' }}>
          <span className="material-symbols-outlined text-[32px]" style={{ color: 'var(--palette-cerulean)' }}>domain</span>
        </div>
        <h3 className="text-2xl font-extrabold mb-2" style={{ color: 'var(--palette-deep-space)' }}>Tell us about your company</h3>
        <p className="text-[13px]" style={{ color: 'rgba(0,23,31,0.55)' }}>
          We use this to brand documents, identify the legal entity, and prefill business data across the workspace.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {[
          { key: 'displayName', label: 'Company name *', placeholder: 'Quotebot ERP' },
          { key: 'legalName', label: 'Legal name *', placeholder: 'Quotebot ERP Private Limited' },
          { key: 'tradingName', label: 'Trading name', placeholder: 'Optional trading name' },
          { key: 'email', label: 'Business email *', placeholder: 'hello@company.com', type: 'email' },
          { key: 'phone', label: 'Mobile number *', placeholder: '+91 98765 43210', type: 'tel' },
          { key: 'website', label: 'Website', placeholder: 'https://company.com' },
          { key: 'gstin', label: 'GSTIN', placeholder: '27AABCA1234A1ZA' },
          { key: 'pan', label: 'PAN', placeholder: 'ABCDE1234F' },
          { key: 'city', label: 'City', placeholder: 'Mumbai' },
          { key: 'state', label: 'State', placeholder: 'Maharashtra' },
          { key: 'country', label: 'Country', placeholder: 'India' },
          { key: 'pincode', label: 'Pincode', placeholder: '400001' },
        ].map((field) => (
          <section key={field.key} className="space-y-2">
            <label className="block text-sm font-medium" style={{ color: 'var(--palette-deep-space)' }}>{field.label}</label>
            <input
              type={field.type || 'text'}
              className="w-full rounded-xl border px-3 py-2 text-sm"
              style={{ borderColor: 'rgba(0,52,89,0.15)' }}
              placeholder={field.placeholder}
              value={companyForm[field.key as keyof CompanyForm]}
              onChange={(event) => setCompanyForm((prev) => ({ ...prev, [field.key]: event.target.value }))}
            />
          </section>
        ))}
      </div>

      <section className="rounded-2xl border border-[var(--erp-border)] bg-slate-50 p-4 space-y-3">
        <label className="block text-sm font-medium" style={{ color: 'var(--palette-deep-space)' }}>Currency</label>
        <select
          className="w-full rounded-xl border px-3 py-2 text-sm bg-white"
          style={{ borderColor: 'rgba(0,52,89,0.15)' }}
          value={companyForm.currency}
          onChange={(event) => setCompanyForm((prev) => ({ ...prev, currency: event.target.value }))}
        >
          <option value="INR">INR (₹)</option>
          <option value="USD">USD ($)</option>
          <option value="EUR">EUR (€)</option>
          <option value="GBP">GBP (£)</option>
        </select>
      </section>

      {companyError && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{companyError}</div>}

      <div className="flex items-center justify-end gap-3">
        <button onClick={finishOnboarding} className="text-[13px] font-medium text-[var(--palette-deep-space)]/55 hover:text-[var(--palette-deep-space)]">
          Save later
        </button>
        <button
          onClick={() => void handleCompanyContinue()}
          disabled={savingCompany}
          className="rounded-xl px-5 py-3 text-sm font-bold transition-all hover:opacity-90 disabled:opacity-50"
          style={{ background: 'var(--palette-cerulean)', color: '#fff' }}
        >
          {savingCompany ? 'Saving...' : 'Continue to legal'}
        </button>
      </div>
    </div>
  );

  const renderLegal = () => (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="text-center">
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4" style={{ background: 'rgba(0,126,167,0.1)' }}>
          <span className="material-symbols-outlined text-[32px]" style={{ color: 'var(--palette-cerulean)' }}>gavel</span>
        </div>
        <h3 className="text-2xl font-extrabold mb-2" style={{ color: 'var(--palette-deep-space)' }}>Terms of Service and Privacy Policy</h3>
        <p className="text-[13px]" style={{ color: 'rgba(0,23,31,0.55)' }}>
          Please scroll to the bottom, then confirm that you accept the terms before continuing.
        </p>
      </div>

      <div
        className="rounded-2xl border bg-white p-5 text-[13px] leading-6 space-y-4"
        style={{ borderColor: 'rgba(0,52,89,0.15)', maxHeight: '52vh', overflowY: 'auto' }}
        onScroll={(event) => {
          const target = event.currentTarget;
          const reachedEnd = target.scrollTop + target.clientHeight >= target.scrollHeight - 16;
          if (reachedEnd) {
            setLegalScrolledToEnd(true);
          }
        }}
      >
        {LEGAL_TEXT.split('\n\n').map((paragraph, index) => (
          <p key={`${index}-${paragraph.slice(0, 18)}`} className={index === 0 || index === 6 ? 'font-bold text-base' : ''} style={{ color: 'rgba(0,23,31,0.8)' }}>
            {paragraph}
          </p>
        ))}
      </div>

      <label className={`flex items-start gap-3 rounded-2xl border p-4 ${legalScrolledToEnd ? 'bg-slate-50' : 'bg-slate-100/60'}`} style={{ borderColor: 'rgba(0,52,89,0.12)' }}>
        <input
          type="checkbox"
          checked={legalAccepted}
          disabled={!legalScrolledToEnd}
          onChange={(event) => setLegalAccepted(event.target.checked)}
          className="mt-1 rounded border-[var(--erp-border)] text-[var(--palette-cerulean)]"
        />
        <span className="text-sm" style={{ color: 'var(--palette-deep-space)' }}>
          I have scrolled through and agree to the placeholder Terms of Service and Privacy Policy.
        </span>
      </label>

      <div className="flex items-center justify-between gap-3">
        <button onClick={() => setStep('company')} className="text-[13px] font-medium text-[var(--palette-deep-space)]/55 hover:text-[var(--palette-deep-space)]">
          Back
        </button>
        <button
          onClick={() => {
            if (legalScrolledToEnd && legalAccepted) {
              setStep('integrations');
            }
          }}
          disabled={!legalScrolledToEnd || !legalAccepted}
          className="rounded-xl px-5 py-3 text-sm font-bold transition-all hover:opacity-90 disabled:opacity-50"
          style={{ background: 'var(--palette-cerulean)', color: '#fff' }}
        >
          Continue to integrations
        </button>
      </div>
    </div>
  );

  const renderIntegrations = () => (
    <div className="space-y-6">
      <div className="text-center max-w-2xl mx-auto">
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4" style={{ background: 'rgba(0,126,167,0.1)' }}>
          <span className="material-symbols-outlined text-[32px]" style={{ color: 'var(--palette-cerulean)' }}>hub</span>
        </div>
        <h3 className="text-2xl font-extrabold mb-2" style={{ color: 'var(--palette-deep-space)' }}>Connect your inbox and WhatsApp</h3>
        <p className="text-[13px]" style={{ color: 'rgba(0,23,31,0.55)' }}>
          Gmail and Outlook open in a popup, while WhatsApp can connect via Meta Business API or the built-in QR flow.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border bg-white p-5 space-y-4" style={{ borderColor: 'rgba(0,52,89,0.15)' }}>
          <div className="flex items-start justify-between gap-4">
            <div>
              <h4 className="text-base font-bold" style={{ color: 'var(--palette-deep-space)' }}>Email</h4>
              <p className="text-[12px]" style={{ color: 'rgba(0,23,31,0.55)' }}>
                Connect Gmail or Outlook so QuotebotERP can detect RFQs and sync inbox data.
              </p>
            </div>
            <span className="rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-wider" style={{ borderColor: 'rgba(0,52,89,0.15)', color: 'var(--palette-cerulean)' }}>
              {connectedEmailCount > 0 ? `${connectedEmailCount} connected` : 'Not connected'}
            </span>
          </div>

          {emailNotice && <div className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-[12px] text-blue-700">{emailNotice}</div>}

          <div className="space-y-2">
            {emailAccounts.map((account) => (
              <div key={account.id} className="flex items-center justify-between rounded-xl border px-3 py-2 text-[12px]" style={{ borderColor: 'rgba(0,52,89,0.12)' }}>
                <div>
                  <p className="font-semibold" style={{ color: 'var(--palette-deep-space)' }}>{account.email_address}</p>
                  <p style={{ color: 'rgba(0,23,31,0.45)' }}>{account.provider}</p>
                </div>
                <span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${account.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                  {account.is_active ? 'active' : 'inactive'}
                </span>
              </div>
            ))}
            {!emailLoading && emailAccounts.length === 0 && (
              <div className="rounded-xl border border-dashed px-3 py-4 text-[12px] text-center" style={{ borderColor: 'rgba(0,52,89,0.15)', color: 'rgba(0,23,31,0.45)' }}>
                No connected email accounts yet.
              </div>
            )}
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <button
              onClick={() => void handleConnectGmail()}
              disabled={gmailConnecting}
              className="flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-all hover:shadow-md disabled:opacity-50"
              style={{ borderColor: 'rgba(0,52,89,0.18)', color: 'var(--palette-deep-space)' }}
            >
              <span className="material-symbols-outlined text-[18px]" style={{ color: '#EA4335' }}>mail</span>
              {gmailConnecting ? 'Connecting...' : 'Connect Gmail'}
            </button>
            <button
              onClick={() => void handleConnectOutlook()}
              disabled={outlookConnecting}
              className="flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-all hover:shadow-md disabled:opacity-50"
              style={{ borderColor: 'rgba(0,52,89,0.18)', color: 'var(--palette-deep-space)' }}
            >
              <span className="material-symbols-outlined text-[18px]" style={{ color: '#0078D4' }}>mail</span>
              {outlookConnecting ? 'Connecting...' : 'Connect Outlook'}
            </button>
          </div>
        </section>

        <section className="rounded-2xl border bg-white p-5 space-y-4" style={{ borderColor: 'rgba(0,52,89,0.15)' }}>
          <div className="flex items-start justify-between gap-4">
            <div>
              <h4 className="text-base font-bold" style={{ color: 'var(--palette-deep-space)' }}>WhatsApp</h4>
              <p className="text-[12px]" style={{ color: 'rgba(0,23,31,0.55)' }}>
                Use Meta Business API or the built-in Baileys QR flow. QR shows right here in the wizard.
              </p>
            </div>
            <span className="rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-wider" style={{ borderColor: 'rgba(0,52,89,0.15)', color: 'var(--palette-cerulean)' }}>
              {connectedWhatsAppCount > 0 ? `${connectedWhatsAppCount} connected` : 'Not connected'}
            </span>
          </div>

          {whatsAppNotice && <div className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-[12px] text-blue-700">{whatsAppNotice}</div>}

          {baileysQr && (
            <div className="rounded-2xl border border-[rgba(0,126,167,0.25)] bg-[rgba(0,126,167,0.04)] p-4 text-center">
              <p className="text-[13px] font-semibold mb-3" style={{ color: 'var(--palette-deep-space)' }}>Scan to connect WhatsApp</p>
              <img src={baileysQr} alt="WhatsApp QR" className="mx-auto h-56 w-56 rounded-xl border border-white bg-white" />
              <p className="mt-3 text-[11px]" style={{ color: 'rgba(0,23,31,0.45)' }}>
                Open WhatsApp, go to Linked Devices, and scan this code.
              </p>
            </div>
          )}

          <div className="space-y-2">
            {whatsAppAccounts.map((account) => (
              <div key={account.id} className="flex items-center justify-between rounded-xl border px-3 py-2 text-[12px]" style={{ borderColor: 'rgba(0,52,89,0.12)' }}>
                <div>
                  <p className="font-semibold" style={{ color: 'var(--palette-deep-space)' }}>
                    {account.client_type === 'meta' ? 'Meta Business API' : 'Baileys QR'}
                  </p>
                  <p style={{ color: 'rgba(0,23,31,0.45)' }}>{account.phone_number || account.meta_phone_number_id || 'Connected'}</p>
                </div>
                <span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${account.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                  {account.is_active ? 'active' : 'inactive'}
                </span>
              </div>
            ))}
            {!whatsAppLoading && whatsAppAccounts.length === 0 && (
              <div className="rounded-xl border border-dashed px-3 py-4 text-[12px] text-center" style={{ borderColor: 'rgba(0,52,89,0.15)', color: 'rgba(0,23,31,0.45)' }}>
                No connected WhatsApp accounts yet.
              </div>
            )}
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <button
              onClick={() => void handleConnectMetaWhatsapp()}
              disabled={metaConnecting}
              className="flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-all hover:shadow-md disabled:opacity-50"
              style={{ borderColor: 'rgba(0,52,89,0.18)', color: 'var(--palette-deep-space)' }}
            >
              <span className="material-symbols-outlined text-[18px]" style={{ color: '#1877F2' }}>business</span>
              {metaConnecting ? 'Connecting...' : 'Meta Business API'}
            </button>
            <button
              onClick={() => void handleConnectBaileys()}
              disabled={baileysConnecting}
              className="flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-all hover:shadow-md disabled:opacity-50"
              style={{ borderColor: 'rgba(0,52,89,0.18)', color: 'var(--palette-deep-space)' }}
            >
              <span className="material-symbols-outlined text-[18px]" style={{ color: '#25D366' }}>qr_code</span>
              {baileysConnecting ? 'Connecting...' : 'Baileys QR'}
            </button>
          </div>

          <p className="text-[11px]" style={{ color: 'rgba(0,23,31,0.45)' }}>
            QR status: {baileysStatus}{baileysAccountId ? ` · Account ${baileysAccountId.slice(0, 8)}` : ''}
          </p>
        </section>
      </div>

      <div className="rounded-2xl border border-[rgba(0,52,89,0.12)] bg-slate-50 p-4 text-sm" style={{ color: 'rgba(0,23,31,0.72)' }}>
        You can finish onboarding after your company profile and legal acceptance are saved. Email and WhatsApp can be connected now or later from within this flow.
      </div>

      <div className="flex items-center justify-between gap-3 pt-2">
        <button onClick={() => setStep('legal')} className="text-[13px] font-medium text-[var(--palette-deep-space)]/55 hover:text-[var(--palette-deep-space)]">
          Back
        </button>
        <button
          onClick={() => setStep('done')}
          className="rounded-xl px-5 py-3 text-sm font-bold transition-all hover:opacity-90"
          style={{ background: 'var(--palette-cerulean)', color: '#fff' }}
        >
          Finish onboarding
        </button>
      </div>
    </div>
  );

  const renderDone = () => (
    <div className="flex flex-col items-center justify-center py-10 text-center space-y-4">
      <div className="w-16 h-16 rounded-2xl flex items-center justify-center" style={{ background: 'rgba(0,126,167,0.1)' }}>
        <span className="material-symbols-outlined text-[32px]" style={{ color: 'var(--palette-cerulean)' }}>check_circle</span>
      </div>
      <h3 className="text-2xl font-extrabold" style={{ color: 'var(--palette-deep-space)' }}>Setup complete</h3>
      <p className="max-w-lg text-[13px]" style={{ color: 'rgba(0,23,31,0.55)' }}>
        Your workspace is ready. You can still revisit email, WhatsApp, and company settings later from the app.
      </p>
      <button
        onClick={finishOnboarding}
        className="rounded-xl px-5 py-3 text-sm font-bold transition-all hover:opacity-90"
        style={{ background: 'var(--palette-cerulean)', color: '#fff' }}
      >
        Go to dashboard
      </button>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[200] overflow-y-auto" style={{ background: 'radial-gradient(circle at top, rgba(0,167,225,0.18), transparent 34%), linear-gradient(180deg, #f7fbfd 0%, #ffffff 38%, #eef7fb 100%)' }}>
      <div className="min-h-screen px-4 py-6 md:px-8 lg:px-12">
        <div className="mx-auto w-full max-w-7xl overflow-hidden rounded-[30px] border border-[rgba(0,52,89,0.12)] bg-white shadow-[0_24px_80px_rgba(0,23,31,0.14)]">
          <div className="flex items-center justify-between border-b border-[rgba(0,52,89,0.08)] px-6 py-5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[rgba(0,52,89,0.1)] bg-white shadow-sm">
                <img src={logo} alt="QuotebotERP" className="h-7 w-7 object-contain" />
              </div>
              <div>
                <h2 className="font-bold text-[15px]" style={{ color: 'var(--palette-deep-space)' }}>Welcome to QuotebotERP</h2>
                <p className="text-[12px]" style={{ color: 'rgba(0,23,31,0.52)' }}>A guided first-run setup for your workspace</p>
              </div>
            </div>
            <button onClick={finishOnboarding} className="rounded-full p-2 text-[rgba(0,23,31,0.45)] transition-colors hover:bg-slate-100 hover:text-[var(--palette-deep-space)]">
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          <div className="h-1" style={{ background: 'rgba(0,52,89,0.08)' }}>
            <div className="h-full transition-all duration-500" style={{ background: 'var(--palette-cerulean)', width: `${(currentIndex / 4) * 100}%` }} />
          </div>

          <div className="px-6 py-6 md:px-8 lg:px-10">
            {step === 'intro' && renderIntro()}
            {step === 'company' && renderCompany()}
            {step === 'legal' && renderLegal()}
            {step === 'integrations' && renderIntegrations()}
            {step === 'done' && renderDone()}
          </div>
        </div>
      </div>
    </div>
  );
};

const BannerAlert: React.FC<{ message: string; actionLabel: string; actionTo: string; onDismiss: () => void }> = ({ message, actionLabel, actionTo, onDismiss }) => (
  <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[150] flex items-center gap-4 px-5 py-3 rounded-2xl shadow-xl max-w-sm w-full mx-4" style={{ background: 'var(--palette-deep-space)', color: 'white' }}>
    <span className="material-symbols-outlined text-[var(--palette-fresh-sky)] text-[20px]">warning</span>
    <p className="flex-1 text-[13px] font-medium">{message}</p>
    <Link to={actionTo} className="text-[12px] font-bold px-3 py-1.5 rounded-lg transition-all hover:opacity-90" style={{ background: 'var(--palette-cerulean)', color: '#fff' }}>
      {actionLabel}
    </Link>
    <button onClick={onDismiss} className="text-white/50 hover:text-white transition-colors ml-1">
      <span className="material-symbols-outlined text-[18px]">close</span>
    </button>
  </div>
);

const OnboardingShell: React.FC = () => {
  const { products } = useApp();
  const [dismissedBanners, setDismissedBanners] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('dismissed_banners');
      return saved ? new Set(JSON.parse(saved) as string[]) : new Set();
    } catch {
      return new Set();
    }
  });

  const noProducts = products.length === 0 && !dismissedBanners.has('no-products');

  return (
    <>
      <OnboardingManager />
      {noProducts && (
        <BannerAlert
          message="Add products so the AI pipeline can match RFQ items."
          actionLabel="Add Products"
          actionTo="/products"
          onDismiss={() => {
            setDismissedBanners((prev) => {
              const next = new Set(prev);
              next.add('no-products');
              localStorage.setItem('dismissed_banners', JSON.stringify([...next]));
              return next;
            });
          }}
        />
      )}
    </>
  );
};

export default OnboardingShell;
