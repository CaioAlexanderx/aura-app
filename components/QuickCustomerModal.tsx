import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { View, Text, StyleSheet, Pressable, TextInput, Platform, Switch, ScrollView, Dimensions } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { companiesApi } from "@/services/api";
import { useAuthStore } from "@/stores/auth";
import { useQueryClient } from "@tanstack/react-query";
import { maskPhone } from "@/utils/masks";
import { erroDoTelefone, TELEFONE_MAX_CARACTERES } from "@/utils/telefone";
import { validarCadastroRapido, nomeValido } from "@/utils/cadastroRapidoCliente";
import { acharClienteRepetido, type ClienteRepetido } from "@/utils/clienteRepetido";
// 09/11/2026 — endereço opcional, recolhido (mockup "Entrega no Caixa").
import { SecaoEndereco } from "@/components/endereco/SecaoEndereco";
// ap-13a (19/12/2026): sem internet, no app para PC, a cliente nasce no computador.
import { falhaDeConexao } from "@/utils/leituraRapida";
import { ehDesktop } from "@/lib/desktop";
import { cadastrarClientePelaFila } from "@/lib/offline/caixaPelaFila";
import {
  ENDERECO_VAZIO, enderecoComecado, enderecoParaApi, erroDoEndereco, type Endereco,
} from "@/components/endereco/endereco";

type Props = {
  visible: boolean;
  onClose: () => void;
  onCustomerCreated: (customer: { id: string; name: string; phone: string }) => void;
  /** Abre já preenchido (reserva do "Quero essa"). Nada é salvo até a pessoa tocar em salvar. */
  inicial?: { nome: string; telefone: string } | null;
  /** No Caixa: a janela sai da página. A animação de entrada da tela (transform) faz o
   *  `fixed` valer para a página inteira, e no celular, rolado até o carrinho, ela abria fora da vista. */
  foraDaPagina?: boolean;
};

/**
 * P0 #7: Quick customer registration modal for PDV
 * Fields: Nome*, Data nascimento, Telefone, Instagram (Nos segue? Sim/Nao)
 * 25/09/2026: só o nome é obrigatório (regra em utils/cadastroRapidoCliente).
 * Renders as a modal overlay that blurs the background
 *
 * feat(dup-prevention, 19/06/2026):
 * Antes de criar, checa o cache de clientes (React Query) por telefone ou
 * nome igual. Se duplicata encontrada, exibe banner com duas ações:
 *   • "Usar existente" → seleciona o cliente já cadastrado no PDV, sem criar
 *   • "Criar assim mesmo" → ignora aviso e prossegue com o cadastro
 */
export function QuickCustomerModal({ visible, onClose, onCustomerCreated, inicial, foraDaPagina }: Props) {
  const { company, user } = useAuthStore();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [phone, setPhone] = useState('');
  const [instagram, setInstagram] = useState('');
  const [followsUs, setFollowsUs] = useState(false);
  const [endereco, setEndereco] = useState<Endereco>(ENDERECO_VAZIO);
  const [saving, setSaving] = useState(false);

  // Estado de duplicata detectada
  const [dupWarning, setDupWarning] = useState<{ id: string; name: string; phone: string } | null>(null);

  // Fechou sem salvar: o próximo cadastro não abre com os dados desta pessoa.
  useEffect(() => {
    if (!visible || !inicial) return;
    const limpar = (nome: string, tel: string) => {
      setName(nome); setPhone(tel); setBirthDate(''); setInstagram(''); setFollowsUs(false); setEndereco(ENDERECO_VAZIO); setDupWarning(null);
    };
    limpar(inicial.nome, maskPhone(inicial.telefone));
    return () => limpar('', '');
  }, [visible, inicial]);

  if (!visible) return null;

  function maskDate(v: string) {
    const nums = v.replace(/\D/g, '').slice(0, 8);
    if (nums.length <= 2) return nums;
    if (nums.length <= 4) return nums.slice(0, 2) + '/' + nums.slice(2);
    return nums.slice(0, 2) + '/' + nums.slice(2, 4) + '/' + nums.slice(4);
  }

  const nameValid = nomeValido(name);
  const phoneValid = phone.replace(/\D/g, '').length >= 10 && !erroDoTelefone(phone);
  const dateValid = birthDate.replace(/\D/g, '').length === 8;
  const canSave = nameValid;

  /** Detecta duplicata no cache local. Retorna o cliente se encontrado.
   *  17/11/2026 (p-168): le todas as listas ['customers', ...] em cache
   *  (a chave do useCustomers leva o sort no fim). */
  function findDuplicate(): ClienteRepetido | null {
    if (!company?.id) return null;
    const listas = qc.getQueriesData<any>({ queryKey: ['customers'] }).map(([, data]) => data);
    return acharClienteRepetido(listas, name, phone);
  }

  /** Executa o POST para criar o cliente (sem checagem de duplicata). */
  async function performSave() {
    if (!company?.id) return;
    const v = validarCadastroRapido({ name, birthDate, phone });
    if (!v.ok) { toast.error(v.erro); return; }
    const erroEndereco = erroDoEndereco(endereco);
    if (erroEndereco) { toast.error(erroEndereco); return; }
    setSaving(true);
    try {
      const res = await companiesApi.createCustomer(company.id, {
        ...v.body,
        instagram: instagram.trim() ? instagram.trim().replace('@', '') : null,
        follows_instagram: followsUs,
        source: 'pdv',
        // Só manda endereço se o operador começou um.
        ...(enderecoComecado(endereco) ? enderecoParaApi(endereco) : {}),
      });
      toast.success(`${name.trim()} cadastrado!`);
      qc.invalidateQueries({ queryKey: ['customers', company.id] });
      onCustomerCreated({ id: res.id, name: res.name || v.body.name, phone: res.phone || phone });
      // Reset form
      setName(''); setBirthDate(''); setPhone(''); setInstagram(''); setFollowsUs(false);
      setEndereco(ENDERECO_VAZIO);
      setDupWarning(null);
      onClose();
    } catch (err: any) {
      // ap-13a: sem internet, no app para PC, a cliente fica guardada no
      // computador e sobe antes das vendas dela (cliente.criar na fila).
      if (falhaDeConexao(err) && ehDesktop()) {
        let motivo: string | null = null;
        const local = await cadastrarClientePelaFila(
          { nome: v.body.name, telefone: v.body.phone, nascimento: v.body.birth_date },
          { companyId: company.id, userId: user?.id ?? null, aoRecusar: (m, msg) => { motivo = msg || m; } },
        );
        if (local) {
          const extras = instagram.trim() || enderecoComecado(endereco);
          toast.success(`Sem internet: ${v.body.name} guardado no computador. Sobe sozinho quando a conexão voltar.`
            + (extras ? ' Instagram e endereço não foram salvos; complete depois em Clientes.' : ''));
          // A lista do Caixa (a da cópia local) passa a ter a cliente nova.
          qc.setQueriesData({ queryKey: ['customers', company.id] }, (old: any) => {
            if (!old || !Array.isArray(old.customers)) return old;
            if (old.customers.some((c: any) => c && c.id === local.id)) return old;
            return { ...old, customers: [local.cliente, ...old.customers], total: (Number(old.total) || old.customers.length) + 1 };
          });
          onCustomerCreated({ id: local.id, name: v.body.name, phone: v.body.phone || phone });
          setName(''); setBirthDate(''); setPhone(''); setInstagram(''); setFollowsUs(false);
          setEndereco(ENDERECO_VAZIO);
          setDupWarning(null);
          onClose();
          return;
        }
        toast.error(motivo || err?.message || 'Erro ao cadastrar cliente');
        return;
      }
      toast.error(err?.message || 'Erro ao cadastrar cliente');
    } finally { setSaving(false); }
  }

  async function handleSave() {
    if (!company?.id) return;
    const v = validarCadastroRapido({ name, birthDate, phone });
    if (!v.ok) { toast.error(v.erro); return; }
    const erroEndereco = erroDoEndereco(endereco);
    if (erroEndereco) { toast.error(erroEndereco); return; }

    // Limpa aviso anterior antes de nova checagem
    setDupWarning(null);

    const dup = findDuplicate();
    if (dup) {
      setDupWarning(dup);
      return; // Aguarda ação do usuário
    }

    await performSave();
  }

  const overlay = (
    <View style={s.overlay}>
      <Pressable style={s.backdrop} onPress={onClose} />
      <View style={s.modal}>
        <View style={s.header}>
          <Text style={s.title}>Cadastro rápido de cliente</Text>
          <Pressable onPress={onClose} style={s.closeBtn}><Icon name="x" size={16} color={Colors.ink3} /></Pressable>
        </View>
        {/* 09/11/2026: com o endereço aberto o formulário passa da altura
            de um celular — rola por dentro, o rodapé fica fixo. */}
        <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>

        <View style={s.field}>
          <Text style={s.label}>Nome completo *</Text>
          <TextInput style={[s.input, nameValid && s.inputValid]} value={name} onChangeText={v => { setName(v); setDupWarning(null); }}
            placeholder="Nome do cliente" placeholderTextColor={Colors.ink3} autoFocus />
        </View>

        <View style={s.row2}>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>Data de nascimento</Text>
            <TextInput style={[s.input, dateValid && s.inputValid]} value={birthDate}
              onChangeText={(v) => setBirthDate(maskDate(v))}
              placeholder="DD/MM/AAAA" placeholderTextColor={Colors.ink3} keyboardType="number-pad" maxLength={10} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>Telefone</Text>
            <TextInput style={[s.input, phoneValid && s.inputValid]} value={phone}
              onChangeText={(v) => { setPhone(maskPhone(v)); setDupWarning(null); }}
              placeholder="(12) 99999-0000" placeholderTextColor={Colors.ink3} keyboardType="phone-pad" maxLength={TELEFONE_MAX_CARACTERES} />
            {erroDoTelefone(phone) && (
              <Text style={{ color: Colors.red, fontSize: 11, marginTop: 4 }} testID="cliente-rapido-telefone-erro">{erroDoTelefone(phone)}</Text>
            )}
          </View>
        </View>

        <View style={s.field}>
          <Text style={s.label}>Instagram</Text>
          <TextInput style={s.input} value={instagram} onChangeText={setInstagram}
            placeholder="@perfil" placeholderTextColor={Colors.ink3} autoCapitalize="none" />
        </View>

        <View style={s.followRow}>
          <Text style={s.followLabel}>Nos segue no Instagram?</Text>
          <Switch value={followsUs} onValueChange={setFollowsUs}
            trackColor={{ true: Colors.green, false: Colors.bg4 }} thumbColor="#fff" />
        </View>

        <SecaoEndereco value={endereco} onChange={setEndereco} testID="cadastro-rapido-endereco" />

        {/* Banner de duplicata */}
        {dupWarning && (
          <View style={s.dupBanner}>
            <View style={s.dupRow}>
              <Icon name="alert" size={14} color={Colors.amber} />
              <Text style={s.dupText}>
                Ja existe um cliente cadastrado: <Text style={{ fontWeight: '700' }}>{dupWarning.name}</Text>
                {dupWarning.phone ? ` (${dupWarning.phone})` : ''}
              </Text>
            </View>
            <View style={s.dupActions}>
              <Pressable
                onPress={() => {
                  onCustomerCreated({ id: dupWarning.id, name: dupWarning.name, phone: dupWarning.phone });
                  setDupWarning(null);
                  setName(''); setBirthDate(''); setPhone(''); setInstagram(''); setFollowsUs(false);
                  setEndereco(ENDERECO_VAZIO);
                  onClose();
                }}
                style={s.dupUseBtn}
              >
                <Text style={s.dupUseTxt}>Usar existente</Text>
              </Pressable>
              <Pressable
                onPress={() => { setDupWarning(null); performSave(); }}
                style={s.dupForceBtn}
                disabled={saving}
              >
                <Text style={s.dupForceTxt}>Criar assim mesmo</Text>
              </Pressable>
            </View>
          </View>
        )}

        </ScrollView>

        <View style={s.actions}>
          <Pressable onPress={onClose} style={s.cancelBtn}><Text style={s.cancelText}>Cancelar</Text></Pressable>
          <Pressable onPress={handleSave} disabled={saving || !canSave}
            style={[s.saveBtn, (!canSave || saving) && { opacity: 0.5 }]}>
            <Text style={s.saveText}>{saving ? 'Salvando...' : 'Cadastrar'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );

  // Web: use div with backdrop-filter for blur effect
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const janela = (
      <div style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50000,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)',
        background: 'rgba(0,0,0,0.5)',
      } as any} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <div style={{ width: '100%', maxWidth: 440, padding: '0 16px' } as any}>
          {overlay}
        </div>
      </div>
    );
    return foraDaPagina ? createPortal(janela, document.body) : janela;
  }

  return overlay;
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)' },
  modal: {
    backgroundColor: Colors.bg3, borderRadius: 20, padding: 24, borderWidth: 1, borderColor: Colors.border2,
    width: '100%', maxWidth: 440, zIndex: 10,
    // 09/11/2026: cabe na tela do celular mesmo com o endereço aberto.
    maxHeight: Math.round(Dimensions.get('window').height * 0.92),
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  title: { fontSize: 18, fontWeight: '700', color: Colors.ink },
  closeBtn: { width: 32, height: 32, borderRadius: 8, backgroundColor: Colors.bg4, alignItems: 'center', justifyContent: 'center' },
  field: { marginBottom: 14 },
  row2: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  label: { fontSize: 11, color: Colors.ink3, fontWeight: '600', marginBottom: 6, letterSpacing: 0.3 },
  input: { backgroundColor: Colors.bg4, borderRadius: 10, borderWidth: 1.5, borderColor: Colors.border, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14, color: Colors.ink },
  inputValid: { borderColor: Colors.green + '66' },
  followRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: Colors.bg4, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: Colors.border, marginBottom: 16 },
  followLabel: { fontSize: 13, color: Colors.ink, fontWeight: '500' },
  // Banner de duplicata
  dupBanner: {
    backgroundColor: Colors.amberD,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.amber + '44',
    marginBottom: 16,
    gap: 10,
  },
  dupRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  dupText: { flex: 1, fontSize: 12, color: Colors.amber, lineHeight: 17 },
  dupActions: { flexDirection: 'row', gap: 8 },
  dupUseBtn: {
    flex: 1,
    paddingVertical: 9, paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: Colors.bg3,
    borderWidth: 1, borderColor: Colors.amber + '55',
    alignItems: 'center',
  },
  dupUseTxt: { fontSize: 12, color: Colors.ink, fontWeight: '700' },
  dupForceBtn: {
    flex: 1,
    paddingVertical: 9, paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: Colors.amber + '22',
    borderWidth: 1, borderColor: Colors.amber + '55',
    alignItems: 'center',
  },
  dupForceTxt: { fontSize: 12, color: Colors.amber, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 10, justifyContent: 'flex-end' },
  cancelBtn: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: Colors.border },
  cancelText: { fontSize: 13, color: Colors.ink3, fontWeight: '500' },
  saveBtn: { backgroundColor: Colors.violet, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10 },
  saveText: { fontSize: 13, color: '#fff', fontWeight: '700' },
});

export default QuickCustomerModal;
