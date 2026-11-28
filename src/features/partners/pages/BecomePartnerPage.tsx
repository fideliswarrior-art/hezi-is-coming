import { useState } from "react";
import { Award, CheckCircle2, ClipboardCheck, MapPin, ShieldCheck, Users } from "lucide-react";
import { usePartnerStore } from "../services/partnerService";

export function BecomePartnerPage({ onBack }: { onBack?: () => void }) {
  const submitPartnerApplication = usePartnerStore((s) => s.submitPartnerApplication);

  const [projectName, setProjectName] = useState("");
  const [contactName, setContactName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [instagram, setInstagram] = useState("");
  const [city, setCity] = useState("");
  const [desiredTier, setDesiredTier] = useState<"qualified" | "event_only">("qualified");
  const [sent, setSent] = useState(false);

  const benefits = [
    {
      icon: Users,
      title: "Gestão de Turmas, Convites & Check-in",
      desc: "Envie o link do seu projeto, aprove seus alunos, organize os dias da semana e registre presença com Ofensiva.",
    },
    {
      icon: Award,
      title: "Avaliador Técnico OVR (/20)",
      desc: "Lance avaliações completas por fundamento com cálculo automático de Mini-OVR, Sub-OVR e Overall (65 → 99).",
    },
    {
      icon: ClipboardCheck,
      title: "Súmula Digital & Ranking Oficial HP",
      desc: "Opere etapas 1x1, 3x3 ou 5x5 direto do celular na beira da quadra com homologação oficial no Ranking HEZI.",
    },
    {
      icon: MapPin,
      title: "Visibilidade no Mapa /treinos",
      desc: "Projetos qualificados com professor habilitado aparecem na vitrine oficial para novos atletas agendarem aula experimental.",
    },
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectName.trim() || !whatsapp.trim()) return;
    submitPartnerApplication({
      project_name: projectName.trim(),
      contact_name: contactName.trim() || projectName.trim(),
      whatsapp: whatsapp.trim(),
      instagram: instagram.trim(),
      city_neighborhood: city.trim(),
      desired_tier: desiredTier,
      message: "",
    });
    setSent(true);
    setProjectName("");
    setContactName("");
    setWhatsapp("");
    setInstagram("");
    setCity("");
  };

  return (
    <div className="p-3 sm:p-5 max-w-4xl mx-auto space-y-4 pb-16">
      <div className="bg-[#111317] text-white rounded-2xl p-6 space-y-2.5 shadow-sm">
        <span className="inline-block bg-[#FF5500] text-white text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full">
          PARCEIRO LICENCIADO HEZI FAM
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
          Leve seu projeto ou campeonato para o próximo nível.
        </h1>
        <p className="text-xs sm:text-sm text-[#9CA3AF]">
          Estrutura profissional para escolinhas, projetos sociais e organizadores de torneios dentro da plataforma HEZI.
        </p>
      </div>

      <div className="space-y-2.5">
        {benefits.map((b) => {
          const Icon = b.icon;
          return (
            <div
              key={b.title}
              className="bg-white border border-[#EAEBEF] rounded-2xl p-4 flex items-start gap-3.5 shadow-xs"
            >
              <div className="w-10 h-10 rounded-xl bg-[#FFF4EE] text-[#FF5500] flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-extrabold text-sm text-[#111317]">{b.title}</h2>
                <p className="text-xs text-[#6E7381] mt-0.5">{b.desc}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="bg-white border border-[#EAEBEF] rounded-2xl p-5 shadow-xs space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#FF5500]" />
          <h3 className="text-sm font-black uppercase text-[#111317]">
            Solicitar Parceria Oficial
          </h3>
        </div>

        {sent ? (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
            <p className="text-xs font-extrabold text-emerald-800 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Solicitação enviada com sucesso!
            </p>
            <p className="text-xs text-emerald-700">
              Nossa equipe recebeu seus dados e entrará em contato pelo WhatsApp para liberar seu Painel do Parceiro.
            </p>
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="px-4 py-2 rounded-xl bg-[#111317] text-white text-xs font-black uppercase"
              >
                Voltar ao Início
              </button>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="Nome do Projeto / Escola *"
              className="px-3.5 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-semibold"
            />
            <input
              type="text"
              required
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Seu Nome (Responsável) *"
              className="px-3.5 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-semibold"
            />
            <input
              type="text"
              required
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="WhatsApp com DDD *"
              className="px-3.5 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-semibold"
            />
            <input
              type="text"
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
              placeholder="Instagram (@projeto)"
              className="px-3.5 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs"
            />
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Cidade / Bairro"
              className="px-3.5 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs"
            />
            <select
              value={desiredTier}
              onChange={(e) => setDesiredTier(e.target.value as "qualified" | "event_only")}
              className="px-3.5 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold"
            >
              <option value="qualified">Escola / Projeto Completo (Turmas + OVR + Eventos)</option>
              <option value="event_only">Organizador de Eventos / Campeonatos</option>
            </select>
            <button
              type="submit"
              className="sm:col-span-2 py-3 rounded-xl bg-[#FF5500] hover:bg-[#e04b00] text-white text-xs font-black uppercase transition"
            >
              Enviar Solicitação de Parceria
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
