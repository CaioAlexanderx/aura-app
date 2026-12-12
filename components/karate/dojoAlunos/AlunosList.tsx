// ============================================================
// AlunosList — F2 (aba "Meus alunos") + filtro/badge de federação (F5a)
//
// Pirâmide por faixa (summary do backend, só ativos), busca + filtros
// status/faixa/federação (client-side sobre a lista carregada) e as
// linhas. Presentational — dados e modais vivem no MeusAlunosTab.
//
// F5a: filtro "Todos/Federados/Só do dojô" segue o MESMO padrão dos
// filtros de status/faixa acima — client-side sobre a lista já
// carregada (o backend também aceita `?federated=true|false` em
// listStudents, mas o MeusAlunosTab faz UMA busca e filtra aqui, igual
// já fazia pra status/faixa; sem round-trip extra).
//
// F11 (09/08/2026 — migration 274): filtro por TAG é DIFERENTE dos
// acima — é SERVER-SIDE, não client-side. Tags não vêm embutidas no
// DojoStudent (ver services/karateDojoStudentsApi.ts), então não há
// como filtrar localmente sem um GET por aluno (N+1). `tags`/`tagFilter`
// vêm prontos do MeusAlunosTab (que já fez o round-trip com `?tag_id=` e
// só entrega aqui a lista JÁ filtrada); esta tela só desenha os chips e
// avisa a troca via `onTagFilterChange` — a busca (`q`) e a paginação
// (banner `hasMore`) continuam funcionando em cima do resultado, sem
// mudança nenhuma nelas.
//
// QA prod 09/08/2026 (item 3, regressão): o filtro de faixa (linha
// "Todas as faixas · Amarela · …") sumia POR COMPLETO ao escolher uma
// tag. Causa: `beltOptions` (abaixo) é derivado da lista `students` JÁ
// CARREGADA — igual aos filtros de status/federação, que também só
// enxergam opções presentes no que foi carregado. Isso sempre foi
// verdade, mas só virou visível com o filtro de tag (F11) porque ele é o
// PRIMEIRO filtro server-side: ao trocar de tag, `students` é TROCADO
// (não filtrado em cima da mesma lista), então uma tag cujos alunos
// dividem uma faixa só encolhia beltOptions pra length 1 — e a linha
// inteira, gated em `beltOptions.length > 1`, desaparecia sem aviso.
// Parecia bug, não "nada pra filtrar aqui".
//
// #1529 (09/12/2026, Sensei): SUPERADO — o filtro de faixa agora é uma
// lista FIXA em ordem (Branca → Preta), não derivada de `students`; só
// "Sem faixa"/"Outras" dependem do que foi carregado.
//
// DECISÃO (documentada também no PR): o filtro de faixa reflete o
// SUBCONJUNTO atual — mesmo comportamento dos filtros de status/
// federação logo acima, que nunca têm gate de visibilidade. Removido o
// `> 1`: a linha fica sempre visível enquanto houver aluno carregado
// (igual aos irmãos), mesmo com uma faixa só (chip único é inofensivo,
// e é melhor que sumir sem explicação).
//
// Regra da casa: dado faltante é NEUTRO (idade/CPF ausentes não viram
// alerta). A única sinalização é menor de 18 sem responsável (LGPD) —
// e mesmo assim discreta, no mesmo tom do resto da meta-linha.
//
// #1482 (ordenação): barra "Ordenar por" com 3 chips (Nome / Faixa /
// Idade). Tocar num chip inativo ativa o critério no sentido natural;
// tocar no ATIVO inverte o sentido. O sentido fica escrito no próprio
// chip ("Nome A→Z", "Faixa: Preta → Branca"…) — nada depende de hover,
// funciona igual em touch. A regra vive em ./helpers (ordenarAlunos),
// aplicada DEPOIS da busca/filtros, então convive com todos eles. A
// mesma ordem vai pro backend (MeusAlunosTab), que ordena a lista inteira.
// A barra é uma linha própria de "visualização" pensada pra receber o
// filtro por sexo (#1483) ao lado, sem mexer nos filtros de cima.
//
// #1483 (filtro por sexo): linha "Sexo" logo acima do "Ordenar por",
// com Todos / Feminino / Masculino. Client-side, igual status/federação
// (combina com busca, filtros e ordenação). "Outro" e "Não informado" só
// aparecem quando existe aluno nessa situação — ninguém some sem aviso:
// com Feminino/Masculino ativo, uma linha avisa quantos ficaram de fora
// por não ter sexo cadastrado e leva direto pra eles. Com o filtro ativo
// a pirâmide passa a contar só aquele grupo (montada da lista carregada,
// só ativos, mesmo agrupamento) e o título diz isso; sem filtro continua
// vindo do summary do backend. Uma linha "Mostrando X de Y" aparece
// sempre que algum filtro esconde alunos.
// ============================================================
import React, { useMemo, useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator,
  StyleSheet, ViewStyle, TextStyle,
} from "react-native";
import { Icon } from "@/components/Icon";
import { KarateColors, KarateRadius } from "@/constants/karateTheme";
import { KarateButton } from "@/components/karate/KarateButton";
import { useDojoLayout } from "@/hooks/useDojoLayout";
import { DojoStudent, DojoStudentsSummary } from "@/services/karateDojoStudentsApi";
import { DojoTag } from "@/services/karateDojoTagsApi";
import {
  agruparPiramidePorFaixa, beltViewFor, maskCpf, onlyDigits, beltFilterOptions, beltFilterKey,
  AlunosSort, AlunosSortKey, alunosSortLabel, ordenarAlunos,
  AlunosSexFilter, SEX_FILTER_LABEL, matchesSexFilter, contarPorSexo, beltRowsFromStudents,
} from "./helpers";

/** Ordem dos chips e o sentido que cada critério assume ao ser escolhido. */
const SORT_CHIPS: { key: AlunosSortKey; label: string; firstDir: AlunosSort["dir"] }[] = [
  { key: "name", label: "Nome", firstDir: "asc" },
  // Faixa começa pela mais alta — é como a pirâmide e o tatame enxergam.
  { key: "belt", label: "Faixa", firstDir: "desc" },
  { key: "age", label: "Idade", firstDir: "asc" },
];

type StatusFilter = "all" | "active" | "inactive";
type FederatedFilter = "all" | "federated" | "dojo_only";

interface Props {
  students: DojoStudent[];
  /** Total real do dojô (sem paginação; já considera o filtro de tag quando ativo) — pode ser maior que students.length. */
  count: number;
  summary: DojoStudentsSummary | null;
  loading: boolean;
  error: boolean;
  schemaPending: boolean;
  onRetry: () => void;
  onOpenStudent: (s: DojoStudent) => void;
  onNew: () => void;
  onImport: () => void;
  /** F11: tags do dojô (todas, ativas e desativadas) — para o filtro. Lista vazia esconde o filtro. */
  tags: DojoTag[];
  /** F11: tag selecionada no filtro (null = todas). Controlado pelo pai — mudar dispara um novo GET com ?tag_id=. */
  tagFilter: string | null;
  onTagFilterChange: (tagId: string | null) => void;
  /** #1482: ordenação atual (controlada pelo pai, que também a manda pro backend). */
  sort: AlunosSort;
  onSortChange: (s: AlunosSort) => void;
}

export function AlunosList({
  students, count, summary, loading, error, schemaPending,
  onRetry, onOpenStudent, onNew, onImport,
  tags, tagFilter, onTagFilterChange,
  sort, onSortChange,
}: Props) {
  const [q, setQ] = useState("");
  // #1520: no celular a pirâmide começa fechada (a lista vem primeiro) e a
  // linha do aluno empilha nome em cima, faixa/situação embaixo.
  const { isPhone } = useDojoLayout();
  const [piramideAberta, setPiramideAberta] = useState(false);
  const mostrarPiramide = !isPhone || piramideAberta;
  // 22/07/2026 — auditoria ativo/inativo (Caio, 21/07/2026: "não podemos
  // cobrar e controlar os inativos... sempre ativos primeiro"): default
  // da lista era "all", divergindo da pirâmide acima (que já só conta
  // ativos, via summary do backend). Trivial, mas fecha a divergência.
  const [status, setStatus] = useState<StatusFilter>("active");
  const [belt, setBelt] = useState<string | null>(null);
  const [federated, setFederated] = useState<FederatedFilter>("all");
  const [sexF, setSexF] = useState<AlunosSexFilter>("all");
  const sexCounts = useMemo(() => contarPorSexo(students), [students]);
  const sexFiltered = sexF !== "all";
  const sexLabel = SEX_FILTER_LABEL[sexF];
  // Opções do filtro: as 3 fixas + "Outro"/"Não informado" só se existirem
  // (ou se estiverem selecionadas, pra não sumir o chip ativo).
  const sexOptions: AlunosSexFilter[] = ["all", "F", "M"];
  if (sexCounts.other > 0 || sexF === "other") sexOptions.push("other");
  if (sexCounts.none > 0 || sexF === "none") sexOptions.push("none");

  // Pirâmide: uma linha POR RÓTULO, faixa mais alta primeiro — agrupamento
  // vive em ./helpers (agruparPiramidePorFaixa), o MESMO helper usado pelo
  // Painel do dojô (app/karate/(dojo)/index.tsx). Não reimplementar aqui —
  // já tivemos o mesmo bug (rótulo duplicado com belt_order divergente)
  // resolvido em dois lugares de formas diferentes.
  // #1483: com filtro por sexo, a pirâmide conta só aquele grupo (da lista
  // carregada, só ativos — mesma regra do summary do backend).
  const sexActive = useMemo(
    () => (sexFiltered ? students.filter((s) => s.status === "active" && matchesSexFilter(s.sex, sexF)) : []),
    [students, sexF, sexFiltered],
  );
  const piramide = useMemo(
    () => agruparPiramidePorFaixa(sexFiltered ? beltRowsFromStudents(sexActive) : summary?.by_belt),
    [summary, sexFiltered, sexActive],
  );
  const maxP = Math.max(1, ...piramide.map((b) => b.count));

  // #1529: lista FIXA e em ordem (Branca → Preta), casando pela posição da
  // faixa e não pelo texto — grafias diferentes do mesmo grau ("Marrom
  // 1°kyu" × "Marrom 1º kyu") viravam chips repetidos. Ver beltFilterOptions.
  const beltOptions = useMemo(() => beltFilterOptions(students, belt), [students, belt]);

  const qDigits = onlyDigits(q);
  const filtered = students.filter((s) => {
    if (status !== "all" && s.status !== status) return false;
    if (belt && beltFilterKey(s.belt_label) !== belt) return false;
    if (federated === "federated" && !s.federated) return false;
    if (federated === "dojo_only" && s.federated) return false;
    if (!matchesSexFilter(s.sex, sexF)) return false;
    if (q.trim()) {
      const byName = s.full_name.toLowerCase().includes(q.trim().toLowerCase());
      const byCpf = qDigits.length >= 3 && (s.cpf ?? "").includes(qDigits);
      if (!byName && !byCpf) return false;
    }
    return true;
  });
  // #1482: ordena DEPOIS de filtrar — a ordem convive com busca e filtros.
  const list = ordenarAlunos(filtered, sort);

  if (loading) {
    return (
      <View style={styles.stateBox}>
        <ActivityIndicator size="large" color={KarateColors.primary} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.stateBox}>
        <Icon name="alert-circle" size={28} color={KarateColors.ink3} />
        <Text style={styles.stateTxt}>Não foi possível carregar os alunos.</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={onRetry} accessibilityRole="button">
          <Text style={styles.retryTxt}>Tentar de novo</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (schemaPending) {
    return (
      <View style={styles.stateBox}>
        <Icon name="information-circle-outline" size={28} color={KarateColors.ink3} />
        <Text style={styles.stateTxt}>O cadastro de alunos ainda não está disponível.</Text>
        <Text style={styles.stateSub}>O servidor ainda não aplicou a atualização (migration 242). Tente de novo mais tarde.</Text>
      </View>
    );
  }

  if (students.length === 0) {
    // F11: lista vazia por causa do filtro de tag (não é "nenhum aluno
    // cadastrado") — mensagem e ação diferentes: limpar o filtro, não
    // cadastrar/importar.
    if (tagFilter) {
      const tagName = tags.find((t) => t.id === tagFilter)?.name ?? "esta tag";
      return (
        <View style={styles.stateBox}>
          <Icon name="pricetag-outline" size={28} color={KarateColors.ink3} />
          <Text style={styles.stateTxt}>Nenhum aluno com a tag "{tagName}".</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => onTagFilterChange(null)} accessibilityRole="button">
            <Text style={styles.retryTxt}>Limpar filtro de tag</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <View style={styles.stateBox}>
        <Icon name="people-outline" size={30} color={KarateColors.ink3} />
        <Text style={styles.stateTxt}>Nenhum aluno cadastrado ainda.</Text>
        <Text style={styles.stateSub}>
          Este é o registro próprio do seu dojô — independente da federação. Cadastre um a um ou importe a sua planilha de uma vez.
        </Text>
        <View style={styles.emptyBtns}>
          <KarateButton label="Cadastrar primeiro aluno" variant="sumi" size="md" onPress={onNew} />
          <KarateButton label="Importar planilha" variant="secondary" size="md" onPress={onImport} />
        </View>
      </View>
    );
  }

  // QA 30/07 (item 1): count > alunos carregados só acontece quando o
  // dojô passou do teto pedido (DOJO_STUDENTS_MAX_LIMIT) — informativo,
  // nunca alarmante; a busca/filtros acima só enxergam quem foi carregado.
  const hasMore = count > students.length;

  return (
    <View style={{ gap: 14 }}>
      {hasMore && (
        <View style={styles.moreBanner}>
          <Icon name="information-circle-outline" size={16} color={KarateColors.ink3} />
          <Text style={styles.moreBannerTxt}>
            Mostrando {students.length} de {count} alunos {tagFilter ? "com esta tag" : "cadastrados"}.
          </Text>
        </View>
      )}

      {summary && (piramide.length > 0 || sexFiltered) && (
        <View style={styles.card}>
          {isPhone ? (
            <TouchableOpacity
              onPress={() => setPiramideAberta((v) => !v)}
              style={styles.cardToggle}
              accessibilityRole="button"
              accessibilityState={{ expanded: piramideAberta }}
              accessibilityLabel={piramideAberta ? "Esconder faixas dos alunos" : "Mostrar faixas dos alunos"}
            >
              <Text style={[styles.cardTitle, { flex: 1 }]}>
                Faixas dos alunos{sexFiltered ? ` · ${sexLabel}` : ""}
              </Text>
              <Icon name={piramideAberta ? "chevron-up" : "chevron-down"} size={18} color={KarateColors.ink3} />
            </TouchableOpacity>
          ) : (
            <Text style={styles.cardTitle}>
              Faixas dos alunos{sexFiltered ? ` · ${sexLabel}` : ""}
            </Text>
          )}
          {sexFiltered ? (
            <Text style={styles.cardSub}>
              Filtrado: {sexActive.length} ativo{sexActive.length === 1 ? "" : "s"} com sexo "{sexLabel}" — a pirâmide conta só os ativos
            </Text>
          ) : (
            <Text style={styles.cardSub}>
              {summary.active} ativo{summary.active === 1 ? "" : "s"} · {summary.inactive} inativo{summary.inactive === 1 ? "" : "s"} — a pirâmide conta só os ativos
            </Text>
          )}
          {sexFiltered && piramide.length === 0 && (
            <Text style={[styles.cardSub, { marginTop: 8 }]}>Nenhum aluno ativo neste filtro.</Text>
          )}
          {mostrarPiramide && <View style={{ gap: 7, marginTop: 8 }}>
            {piramide.map((b) => {
              const v = beltViewFor(b.belt_label);
              return (
                <View key={b.belt_label ?? "sem-faixa"} style={styles.pyRow}>
                  <Text style={styles.pyLabel} numberOfLines={1}>{v.label}</Text>
                  <View style={styles.pyTrack}>
                    <View style={[styles.pyBar, { width: `${(b.count / maxP) * 100}%`, backgroundColor: v.color }]} />
                  </View>
                  <Text style={styles.pyNum}>{b.count}</Text>
                </View>
              );
            })}
          </View>}
        </View>
      )}

      <View style={styles.search}>
        <Icon name="search" size={16} color={KarateColors.ink3} />
        <TextInput
          style={styles.searchInput}
          value={q}
          onChangeText={setQ}
          placeholder="Buscar por nome ou CPF"
          placeholderTextColor={KarateColors.ink4}
        />
      </View>

      <View style={styles.filters}>
        {([["all", "Todos"], ["active", "Ativos"], ["inactive", "Inativos"]] as [StatusFilter, string][]).map(([key, label]) => (
          <TouchableOpacity
            key={key}
            style={[styles.chipBtn, status === key && styles.chipBtnOn]}
            onPress={() => setStatus(key)}
            accessibilityRole="button"
            accessibilityState={{ selected: status === key }}
          >
            <Text style={[styles.chipBtnTxt, status === key && styles.chipBtnTxtOn]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.filters}>
        {([["all", "Todos"], ["federated", "Federados"], ["dojo_only", "Só do dojô"]] as [FederatedFilter, string][]).map(([key, label]) => (
          <TouchableOpacity
            key={key}
            style={[styles.chipBtn, federated === key && styles.chipBtnOn]}
            onPress={() => setFederated(key)}
            accessibilityRole="button"
            accessibilityState={{ selected: federated === key }}
          >
            <Text style={[styles.chipBtnTxt, federated === key && styles.chipBtnTxtOn]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* F11: filtro por tag — SERVER-SIDE (ver nota no topo do arquivo);
          selecionar dispara um novo GET no MeusAlunosTab, diferente dos
          filtros acima (client-side sobre a lista já carregada). */}
      {tags.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.beltFilters}>
          <TouchableOpacity
            style={[styles.chipBtn, !tagFilter && styles.chipBtnOn]}
            onPress={() => onTagFilterChange(null)}
            accessibilityRole="button"
            accessibilityState={{ selected: !tagFilter }}
          >
            <Text style={[styles.chipBtnTxt, !tagFilter && styles.chipBtnTxtOn]}>Todas as tags</Text>
          </TouchableOpacity>
          {tags.map((t) => {
            const on = tagFilter === t.id;
            return (
              <TouchableOpacity
                key={t.id}
                style={[styles.chipBtn, on && styles.chipBtnOn, !t.active && styles.chipBtnHistoric]}
                onPress={() => onTagFilterChange(on ? null : t.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.chipBtnTxt, on && styles.chipBtnTxtOn]}>
                  {t.name}{!t.active ? " · desativada" : ""}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {/* QA 09/08/2026 (item 3): antes gated em `beltOptions.length > 1` —
          quando o filtro de tag (server-side, ver nota no topo do arquivo)
          estreitava a lista a uma faixa só, a linha inteira sumia sem
          explicação (parecia bug, não "sem o que filtrar"). Removido o
          corte: agora se comporta como os filtros de status/federação acima
          (sem gate nenhum) — reflete o SUBCONJUNTO atual e fica sempre
          visível enquanto houver aluno carregado, mesmo com uma faixa só.
          #1529: os chips agora são FIXOS (Branca → Preta), ver beltOptions. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.beltFilters}>
        <TouchableOpacity
          style={[styles.chipBtn, !belt && styles.chipBtnOn]}
          onPress={() => setBelt(null)}
          accessibilityRole="button"
        >
          <Text style={[styles.chipBtnTxt, !belt && styles.chipBtnTxtOn]}>Todas as faixas</Text>
        </TouchableOpacity>
        {beltOptions.map((b) => (
          <TouchableOpacity
            key={b.key}
            style={[styles.chipBtn, belt === b.key && styles.chipBtnOn]}
            onPress={() => setBelt(belt === b.key ? null : b.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: belt === b.key }}
            accessibilityLabel={`Filtrar faixa: ${b.label}`}
          >
            <Text style={[styles.chipBtnTxt, belt === b.key && styles.chipBtnTxtOn]}>{b.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* #1483: filtro por sexo — combina com busca, filtros e ordenação. */}
      <View style={styles.sortBar}>
        <Text style={styles.sortLbl}>Sexo</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.beltFilters}>
          {sexOptions.map((k) => {
            const on = sexF === k;
            const n = k === "other" ? sexCounts.other : k === "none" ? sexCounts.none : null;
            const label = n != null ? `${SEX_FILTER_LABEL[k]} (${n})` : SEX_FILTER_LABEL[k];
            return (
              <TouchableOpacity
                key={k}
                style={[styles.chipBtn, on && styles.chipBtnOn, k === "none" && styles.chipBtnHistoric]}
                onPress={() => setSexF(on && k !== "all" ? "all" : k)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`Filtrar sexo: ${SEX_FILTER_LABEL[k]}`}
              >
                <Text style={[styles.chipBtnTxt, on && styles.chipBtnTxtOn]}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* #1483: quem não tem sexo cadastrado não some sem aviso. */}
      {(sexF === "F" || sexF === "M" || sexF === "other") && sexCounts.none > 0 && (
        <TouchableOpacity
          style={styles.sexWarn}
          onPress={() => setSexF("none")}
          accessibilityRole="button"
          accessibilityLabel="Ver alunos sem sexo cadastrado"
        >
          <Icon name="information-circle-outline" size={15} color={KarateColors.ink3} />
          <Text style={styles.sexWarnTxt}>
            {sexCounts.none} aluno{sexCounts.none === 1 ? "" : "s"} sem sexo cadastrado {sexCounts.none === 1 ? "não entra" : "não entram"} neste filtro.{" "}
            <Text style={styles.sexWarnLink}>Ver quem {sexCounts.none === 1 ? "é" : "são"}</Text>
          </Text>
        </TouchableOpacity>
      )}

      {/* #1482: ordenação — tocar no chip ativo inverte o sentido. */}
      <View style={styles.sortBar}>
        <Text style={styles.sortLbl}>Ordenar por</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.beltFilters}>
          {SORT_CHIPS.map((c) => {
            const on = sort.key === c.key;
            const label = on ? alunosSortLabel(sort) : c.label;
            return (
              <TouchableOpacity
                key={c.key}
                style={[styles.chipBtn, on && styles.chipBtnOn]}
                onPress={() =>
                  onSortChange(on
                    ? { key: c.key, dir: sort.dir === "asc" ? "desc" : "asc" }
                    : { key: c.key, dir: c.firstDir })
                }
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={on ? `Ordenado por ${label}. Toque para inverter.` : `Ordenar por ${c.label}`}
              >
                <Text style={[styles.chipBtnTxt, on && styles.chipBtnTxtOn]}>{on ? `⇅ ${label}` : label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* #1483: contador deixa claro quando a lista está filtrada. */}
      {list.length > 0 && list.length !== students.length && (
        <Text style={styles.resultCount}>
          Mostrando {list.length} de {students.length} aluno{students.length === 1 ? "" : "s"}
          {sexFiltered ? ` · ${sexLabel}` : ""} — há filtros ativos
        </Text>
      )}

      {list.map((s) => {
        const v = beltViewFor(s.belt_label);
        const minor = s.age != null && s.age < 18;
        return (
          <TouchableOpacity
            key={s.id}
            style={[styles.row, isPhone && styles.rowPhone]}
            onPress={() => onOpenStudent(s)}
            accessibilityRole="button"
            accessibilityLabel={`Abrir ficha de ${s.full_name}`}
            activeOpacity={0.8}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.nome} numberOfLines={isPhone ? 2 : 1}>{s.full_name}</Text>
              <Text style={styles.meta} numberOfLines={1}>
                {s.age != null ? `${s.age} anos` : "Idade não informada"}
                {s.cpf ? ` · CPF ${maskCpf(s.cpf)}` : ""}
                {minor && s.guardian?.full_name ? ` · Resp.: ${s.guardian.full_name}` : ""}
                {minor && !s.guardian ? " · Sem responsável" : ""}
              </Text>
            </View>
            {/* #1520: no celular as etiquetas descem para baixo do nome */}
            <View style={isPhone ? styles.badgesPhone : styles.badges}>
              {s.federated && (
                <View style={styles.fedBadge}>
                  <Icon name="shield" size={11} color={KarateColors.ok} />
                  <Text style={styles.fedBadgeTxt}>Federado</Text>
                </View>
              )}
              <View style={[styles.chip, { backgroundColor: v.color }]}>
                <Text style={[styles.chipTxt, { color: v.textColor }]}>{v.label}</Text>
              </View>
              <View style={[styles.status, s.status === "active" ? styles.statusOk : styles.statusPend]}>
                <Icon
                  name={s.status === "active" ? "checkmark-circle" : "close-circle"}
                  size={13}
                  color={s.status === "active" ? KarateColors.ok : KarateColors.ink3}
                />
                <Text style={[styles.statusTxt, { color: s.status === "active" ? KarateColors.ok : KarateColors.ink3 }]}>
                  {s.status === "active" ? "Ativo" : "Inativo"}
                </Text>
              </View>
            </View>
            <Icon name="chevron-right" size={16} color={KarateColors.ink4} />
          </TouchableOpacity>
        );
      })}

      {list.length === 0 && (
        <View style={styles.stateBox}>
          <Icon name="search" size={22} color={KarateColors.ink3} />
          <Text style={styles.stateTxt}>Nenhum aluno com esses filtros.</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stateBox: { alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 40 } as ViewStyle,
  stateTxt: { fontSize: 14, fontWeight: "600", color: KarateColors.ink2, textAlign: "center" } as TextStyle,
  stateSub: { fontSize: 12, color: KarateColors.ink3, textAlign: "center", maxWidth: 340, lineHeight: 17 } as TextStyle,
  emptyBtns: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 8, justifyContent: "center" } as ViewStyle,
  retryBtn: { marginTop: 6, backgroundColor: KarateColors.primarySoft, borderRadius: KarateRadius.sm, paddingVertical: 8, paddingHorizontal: 16 } as ViewStyle,
  retryTxt: { fontSize: 13, fontWeight: "700", color: KarateColors.primary } as TextStyle,

  moreBanner: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: KarateColors.bg2, borderRadius: KarateRadius.sm, borderWidth: 1, borderColor: KarateColors.border, paddingVertical: 9, paddingHorizontal: 12 } as ViewStyle,
  moreBannerTxt: { flex: 1, fontSize: 12, color: KarateColors.ink3, lineHeight: 16 } as TextStyle,

  card: { backgroundColor: KarateColors.surface, borderRadius: KarateRadius.md, borderWidth: 1, borderColor: KarateColors.border, padding: 14 } as ViewStyle,
  cardTitle: { fontSize: 14, fontWeight: "800", color: KarateColors.ink } as TextStyle,
  cardSub: { fontSize: 12, color: KarateColors.ink3, marginTop: 2 } as TextStyle,
  pyRow: { flexDirection: "row", alignItems: "center", gap: 10 } as ViewStyle,
  pyLabel: { width: 92, fontSize: 12, color: KarateColors.ink2 } as TextStyle,
  pyTrack: { flex: 1, height: 14, borderRadius: 7, backgroundColor: KarateColors.bg2, overflow: "hidden" } as ViewStyle,
  pyBar: { height: 14, borderRadius: 7, borderWidth: 1, borderColor: "rgba(0,0,0,0.08)" } as ViewStyle,
  pyNum: { width: 24, textAlign: "right", fontSize: 12, fontWeight: "800", color: KarateColors.ink, fontFamily: "monospace" } as TextStyle,

  search: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: KarateColors.surface, borderWidth: 1, borderColor: KarateColors.border, borderRadius: KarateRadius.sm, paddingHorizontal: 12 } as ViewStyle,
  searchInput: { flex: 1, fontSize: 14, color: KarateColors.ink, paddingVertical: 11 } as TextStyle,

  filters: { flexDirection: "row", gap: 8 } as ViewStyle,
  sexWarn: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: -4 } as ViewStyle,
  sexWarnTxt: { flex: 1, fontSize: 12, color: KarateColors.ink3, lineHeight: 16 } as TextStyle,
  sexWarnLink: { color: KarateColors.primary, fontWeight: "700" } as TextStyle,
  resultCount: { fontSize: 12, color: KarateColors.ink3, marginTop: -4 } as TextStyle,
  sortBar: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 2 } as ViewStyle,
  sortLbl: { fontSize: 11, fontWeight: "700", color: KarateColors.ink4, textTransform: "uppercase", letterSpacing: 0.4 } as TextStyle,
  beltFilters: { flexDirection: "row", gap: 8, paddingRight: 8 } as ViewStyle,
  chipBtn: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: KarateColors.border, backgroundColor: KarateColors.surface } as ViewStyle,
  chipBtnOn: { backgroundColor: KarateColors.primarySoft, borderColor: KarateColors.primaryLine } as ViewStyle,
  // F11: tag desativada no filtro (ainda pode ter alunos marcados no
  // histórico) — mesma sinalização tracejada usada no seletor de tags do form.
  chipBtnHistoric: { borderStyle: "dashed" } as ViewStyle,
  chipBtnTxt: { fontSize: 12, fontWeight: "600", color: KarateColors.ink3 } as TextStyle,
  chipBtnTxtOn: { color: KarateColors.primary, fontWeight: "700" } as TextStyle,

  badges: { flexDirection: "row", alignItems: "center", gap: 10 } as ViewStyle,
  // #1520 celular: nome ocupa a linha toda; etiquetas numa 2ª linha.
  badgesPhone: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6, width: "100%", order: 3 as any } as ViewStyle,
  rowPhone: { flexWrap: "wrap", rowGap: 8, minHeight: 64 } as ViewStyle,
  cardToggle: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 28 } as ViewStyle,
  row: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: KarateColors.surface, borderRadius: KarateRadius.md, borderWidth: 1, borderColor: KarateColors.border, padding: 12 } as ViewStyle,
  nome: { fontSize: 14, fontWeight: "700", color: KarateColors.ink } as TextStyle,
  meta: { fontSize: 11.5, color: KarateColors.ink3, marginTop: 2 } as TextStyle,
  fedBadge: { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: KarateColors.okSoft, borderRadius: 999, paddingVertical: 3, paddingHorizontal: 7 } as ViewStyle,
  fedBadgeTxt: { fontSize: 10, fontWeight: "700", color: KarateColors.ok } as TextStyle,
  chip: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: "rgba(0,0,0,0.08)" } as ViewStyle,
  chipTxt: { fontSize: 11, fontWeight: "800" } as TextStyle,
  status: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999 } as ViewStyle,
  statusOk: { backgroundColor: KarateColors.okSoft } as ViewStyle,
  statusPend: { backgroundColor: KarateColors.bg2 } as ViewStyle,
  statusTxt: { fontSize: 11, fontWeight: "700" } as TextStyle,
});
