import type {
  ConceptCard,
  LineCitation,
  MindMapDocument,
  MindNodeMeta,
  SearchHit,
  SourceSlice,
} from "@every-mind/contracts";
import type { MindMapController } from "nsh-mindmap";
import type { HostApi, QaResponse } from "./host-api";
import { computed, effect, signal, windowSize } from "nsh";
import {
  createMindMap,
  createMindMapController,
  exportMindMapPng,
} from "nsh-mindmap";
import { createGatewayState } from "./gateway-state";
import { createHostApi } from "./host-api";

export type DrawerTab = "card" | "qa" | "gateway";
export type ViewModePreference = "auto" | "canvas" | "outline";

export interface WorkbenchStateOptions {
  initialMap?: MindMapDocument;
  hostApi?: HostApi;
  hostBaseUrl?: string;
  autoConnect?: boolean;
}

export function createWorkbenchState(options: WorkbenchStateOptions = {}) {
  const initial =
    options.initialMap ??
    createMindMap<MindNodeMeta>(
      "main",
      "MindGrove",
      "2026-12-11T00:00:00.000Z",
    );

  const api =
    options.hostApi ??
    createHostApi(
      options.hostBaseUrl ? { baseUrl: options.hostBaseUrl } : undefined,
    );

  const controller: MindMapController<MindNodeMeta> =
    createMindMapController<MindNodeMeta>({
      initialDocument: initial,
    });

  const hostOnline = signal(false);
  const loading = signal(false);
  const errorMessage = signal<string | null>(null);
  const noticeMessage = signal<string | null>(null);

  const viewPreference = signal<ViewModePreference>("auto");
  const effectiveViewMode = computed<"canvas" | "outline">(() => {
    const pref = viewPreference();
    if (pref !== "auto") return pref;
    return windowSize().width < 720 ? "outline" : "canvas";
  });

  const isEmpty = computed(
    () => Object.keys(controller.document().nodes).length <= 1,
  );
  const selectedNode = computed(() => {
    const id = controller.selectedId();
    if (!id) return null;
    return controller.document().nodes[id] ?? null;
  });

  const drawerOpen = signal(false);
  const drawerTab = signal<DrawerTab>("card");

  const pasteModalOpen = signal(false);
  const pasteTitle = signal("");
  const pasteContent = signal("");
  const ingesting = signal(false);

  const searchQuery = signal("");
  const searchHits = signal<SearchHit[]>([]);
  const searching = signal(false);

  const activeCard = signal<ConceptCard | null>(null);
  const cardLoading = signal(false);
  const activeSlice = signal<SourceSlice | null>(null);
  const sliceLoading = signal(false);

  const qaInput = signal("");
  const qaLoading = signal(false);
  const qaAnswer = signal<QaResponse | null>(null);

  const gateway = createGatewayState(api, errorMessage, noticeMessage);
  const { refreshGatewayAndLint } = gateway;

  let lastLoadedSlug = "";

  async function refreshMapFromHost(): Promise<void> {
    const doc = await api.getDefaultMap();
    controller.replaceDocument(doc);
  }

  async function syncFromHost(): Promise<void> {
    loading.set(true);
    errorMessage.set(null);
    try {
      const health = await api.checkHealth();
      hostOnline.set(Boolean(health.ok));
      await refreshMapFromHost();
      await refreshGatewayAndLint();
    } catch {
      hostOnline.set(false);
    } finally {
      loading.set(false);
    }
  }

  async function loadConceptCard(slug: string): Promise<void> {
    if (!slug) {
      activeCard.set(null);
      activeSlice.set(null);
      return;
    }
    cardLoading.set(true);
    activeSlice.set(null);
    try {
      const card = await api.getConcept(slug);
      activeCard.set(card);
    } catch (error) {
      errorMessage.set(
        error instanceof Error ? error.message : "Failed to load concept card",
      );
    } finally {
      cardLoading.set(false);
    }
  }

  async function loadSourceSlice(citation: LineCitation): Promise<void> {
    sliceLoading.set(true);
    try {
      const slice = await api.getSourceSlice(citation);
      activeSlice.set(slice);
    } catch (error) {
      errorMessage.set(
        error instanceof Error ? error.message : "Failed to load source slice",
      );
    } finally {
      sliceLoading.set(false);
    }
  }

  async function reviewActiveCard(): Promise<void> {
    const current = activeCard();
    if (!current) return;
    try {
      const updated = await api.updateConceptStatus(
        current.frontmatter.slug,
        "reviewed",
      );
      activeCard.set(updated);
      noticeMessage.set(`已确认概念卡：${updated.frontmatter.title}`);
    } catch (error) {
      errorMessage.set(
        error instanceof Error ? error.message : "Failed to mark reviewed",
      );
    }
  }

  async function submitPasteIngest(): Promise<boolean> {
    const content = pasteContent().trim();
    if (!content) {
      errorMessage.set("请先粘贴 LLM 回答、笔记或知识原料。");
      return false;
    }
    ingesting.set(true);
    errorMessage.set(null);
    try {
      const selected = controller.selectedId();
      const result = await api.ingestSource({
        content,
        ...(pasteTitle().trim() ? { title: pasteTitle().trim() } : {}),
        origin: "paste",
        mapId: controller.document().id,
        ...(selected ? { parentNodeId: selected } : {}),
      });
      if (result.patchBatch && result.appliedCount > 0) {
        controller.applyBatch(result.patchBatch, { recordHistory: true });
        const createdOp = result.patchBatch.operations.find(
          (op) => op.type === "create_node",
        );
        if (createdOp && createdOp.type === "create_node") {
          controller.select(createdOp.node.id);
          controller.ensureNodeVisible(createdOp.node.id, { animated: true });
        }
      } else {
        await refreshMapFromHost();
      }
      await refreshGatewayAndLint();
      pasteTitle.set("");
      pasteContent.set("");
      pasteModalOpen.set(false);
      noticeMessage.set(
        `已蒸馏 ${String(result.compiledSlugs.length)} 张概念卡并入树（+${String(result.appliedCount)} 变更）`,
      );
      if (result.compiledSlugs[0]) {
        drawerOpen.set(true);
        drawerTab.set("card");
        lastLoadedSlug = result.compiledSlugs[0];
        await loadConceptCard(result.compiledSlugs[0]);
      }
      return true;
    } catch (error) {
      errorMessage.set(
        error instanceof Error
          ? error.message
          : "蒸馏入树失败，请检查本地宿主。",
      );
      return false;
    } finally {
      ingesting.set(false);
    }
  }

  async function runSearch(queryOverride?: string): Promise<void> {
    const q = (queryOverride ?? searchQuery()).trim();
    if (!q) {
      searchHits.set([]);
      return;
    }
    searching.set(true);
    try {
      const hits = await api.search(q, 8);
      searchHits.set(hits);
    } catch (error) {
      errorMessage.set(error instanceof Error ? error.message : "检索失败");
    } finally {
      searching.set(false);
    }
  }

  async function focusSearchHit(hit: SearchHit): Promise<void> {
    const nodeId = hit.mapNodeIds[0];
    if (nodeId && Object.hasOwn(controller.document().nodes, nodeId)) {
      controller.select(nodeId);
      controller.ensureNodeVisible(nodeId, { animated: true });
    }
    drawerOpen.set(true);
    drawerTab.set("card");
    await loadConceptCard(hit.slug);
  }

  async function openNodeInspector(nodeId: string): Promise<void> {
    controller.select(nodeId);
    drawerOpen.set(true);
    drawerTab.set("card");
    const slug = controller.document().nodes[nodeId]?.meta?.conceptSlug;
    if (slug) {
      await loadConceptCard(slug);
    } else {
      activeCard.set(null);
      activeSlice.set(null);
    }
  }

  async function submitQa(): Promise<void> {
    const question = qaInput().trim();
    if (!question) return;
    qaLoading.set(true);
    errorMessage.set(null);
    try {
      const res = await api.ask(question);
      qaAnswer.set(res);
    } catch (error) {
      errorMessage.set(error instanceof Error ? error.message : "问答请求失败");
    } finally {
      qaLoading.set(false);
    }
  }

  async function exportPngSnapshot(): Promise<number> {
    try {
      const blob = await exportMindMapPng(controller, { scale: 2 });
      noticeMessage.set(
        `已导出高清导图 PNG（${String(Math.round(blob.size / 1024))} KB）`,
      );
      return blob.size;
    } catch (error) {
      errorMessage.set(
        error instanceof Error ? error.message : "导出 PNG 失败",
      );
      return 0;
    }
  }

  effect(() => {
    const slug = selectedNode()?.meta?.conceptSlug ?? "";
    if (!slug) {
      if (lastLoadedSlug !== "") {
        lastLoadedSlug = "";
        activeCard.set(null);
        activeSlice.set(null);
      }
      return;
    }
    if (slug !== lastLoadedSlug && hostOnline()) {
      lastLoadedSlug = slug;
      void loadConceptCard(slug);
    }
  });

  if (options.autoConnect !== false) {
    effect(() => {
      void syncFromHost();
      const disposeWs = api.connectRealtime(
        (frame) => {
          if (
            frame.type === "map-updated" ||
            frame.type === "ingest-completed"
          ) {
            void refreshMapFromHost();
            void refreshGatewayAndLint();
          }
        },
        (online) => {
          hostOnline.set(online);
        },
      );
      return disposeWs;
    });
  }

  return {
    api,
    controller,
    hostOnline,
    loading,
    errorMessage,
    noticeMessage,
    viewPreference,
    effectiveViewMode,
    isEmpty,
    selectedNode,
    drawerOpen,
    drawerTab,
    pasteModalOpen,
    pasteTitle,
    pasteContent,
    ingesting,
    searchQuery,
    searchHits,
    searching,
    activeCard,
    cardLoading,
    activeSlice,
    sliceLoading,
    qaInput,
    qaLoading,
    qaAnswer,
    ...gateway,
    syncFromHost,
    loadConceptCard,
    loadSourceSlice,
    reviewActiveCard,
    submitPasteIngest,
    runSearch,
    focusSearchHit,
    openNodeInspector,
    submitQa,
    exportPngSnapshot,
  };
}

export type WorkbenchState = ReturnType<typeof createWorkbenchState>;
