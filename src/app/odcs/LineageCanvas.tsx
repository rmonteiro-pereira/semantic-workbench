import { useLineageSummary } from './useLineageSummary';
import { useLineageRows } from './useLineageRows';
import { useLineageLines, useLineageEdges, BUNDLE_PREFIX } from './useLineageLines';
import { useLineageGeometry } from './useLineageGeometry';
import { useLineageNodes } from './useLineageNodes';
/** Displays column-level lineage with path highlighting, paging and reversible graph expansion. */
import { nodeLabel } from './lineage';
import { useFarZoom } from '../graph/FarZoom';
import { useStageSize } from '../graph/stage-size';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useActionHistory } from '../workspace/ActionHistoryContext';
import { useRecordedState } from '../workspace/hooks/useRecordedState';
import { ReactFlow, Background, type Edge, type ReactFlowInstance } from '@xyflow/react';
import { X } from 'lucide-react';
import { LineageLegend } from './LineageLegend';

import { currentStep } from '../graph/walk';
import { aroundHops, around } from './lineage';
import { registerSet, type Direction } from '../graph/expansion';

import { PIERCE_BUDGET, PIERCE_MAX } from '../graph/pierce';
import { PierceBanner } from '../graph/PierceControls';
import { type Fullscreen } from '../graph/fullscreen';
import { Modal } from '../projects/Modal';
import { SelectedPath } from './SelectedPath';
import { useNarrowScreen } from '../workspace/hooks/useNarrowScreen';
import { closure, findAssets, selectionNodes, cardOfNode, type LineageGraph, type LineageCard } from './lineage';
import { LineageCardNode } from './LineageCard';

import { CARD_NAME_PX } from './lineage-view';
import { NAME_MIN_PX } from '../graph/overview-capacity';
import { edgeTypes } from './LineageEdge';
import { LineageSubbar, LineageToolbar, LineageViewportControls } from './LineageToolbar';
import { MeasurementWatchdog, useMeasuredNodeSizes } from './useLineageLayout';
import { useLineagePierce } from './useLineagePierce';
import { useLineageReach } from './useLineageReach';
import { useCardAnchor, useLineageViewport } from './useLineageViewport';
import { useLineageWalk } from './useLineageWalk';
import './odcs.css';
// The selected column’s path is emphasized while unrelated rows dim. Navigation records expansions
// and centers; ELK lays out row ports in a worker.
const nodeTypes = { card: LineageCardNode };
// The mapping canvas (src/app/mappings/MappingCanvas.tsx) reuses this canvas with mapping names and
// lines.
type Props = {
  mode?: 'lineage' | 'mapping';
  toolbarExtra?: React.ReactNode;
  cardFilter?: (card: LineageCard) => boolean;
  onFinding?: (card: LineageCard, message: string) => void;
  selectionExtra?: (selected: string, path: { nodes: Set<string>; edges: Set<number> } | null) => React.ReactNode;
  graph: LineageGraph;
  center: string;
  ariaLabel?: string;
  fullscreen?: Fullscreen;
  compact?: boolean;
  storageKey?: string;
  historyKey?: string;
  pierceFromCenter?: boolean;
  onCenterChange?: (id: string) => void;
  onOpenAsset?: (card: LineageCard) => void;
  onNeighborhood?: (card: LineageCard) => void;
  groupOf?: (card: LineageCard) => { name: string; color: string } | undefined;
};
/** Displays lineage cards with navigation, path highlighting and graph expansion. */
export function LineageCanvas({
  mode = 'lineage',
  toolbarExtra,
  cardFilter,
  onFinding,
  selectionExtra,
  graph,
  center: initial,
  ariaLabel = 'Lineage graph',
  fullscreen,
  compact = false,
  storageKey,
  historyKey = 'lineage',
  pierceFromCenter = false,
  onCenterChange,
  onOpenAsset,
  onNeighborhood,
  groupOf,
}: Props) {
  const actionHistory = useActionHistory();
  const [overview, setOverview] = useState(true);
  const mapping = mode === 'mapping';
  const reachOf = mapping ? aroundHops : around;
  const { walk, dispatch, center, steps, setSteps, sets, walkTo } = useLineageWalk({ graph, initial, historyKey, storageKey, onCenterChange });
  const farZoom = useFarZoom();
  const [selected, setSelected] = useRecordedState(`${historyKey}.selected`, '');
  const stage = useRef<HTMLDivElement | null>(null);
  const stageSize = useStageSize(stage, !!selected);
  const [openColumns, setOpenColumns] = useRecordedState<Set<string>>(`${historyKey}.openColumns`, () => new Set());
  const [showResults, setShowResults] = useState(false);
  const [pathOpen, setPathOpen] = useState(false);
  // On a narrow window, and in the embedded canvas, the path opens in a dialog so the canvas keeps its room.
  const pathInDialog = useNarrowScreen() || compact;
  const [showMetrics, setShowMetrics] = useRecordedState(`${historyKey}.showMetrics`, true);
  const [showExternal, setShowExternal] = useRecordedState(`${historyKey}.showExternal`, true);
  const [openGroups, setOpenGroups] = useRecordedState<Set<string>>(`${historyKey}.openGroups`, () => new Set());
  // Card pairs whose bundled line was clicked, so their lines show one by one.
  const [splitPairs, setSplitPairs] = useRecordedState<Set<string>>(`${historyKey}.splitPairs`, () => new Set());
  // The extras of one centre do not carry over to the next. A canvas that appears already holds
  // what Back or Forward gave it, so only a change of centre clears them.
  const shownCenter = useRef(center);
  useEffect(() => {
    if (shownCenter.current === center) return;
    shownCenter.current = center;
    setSelected('');
    setOpenColumns(new Set());
    setOpenGroups(new Set());
    setSplitPairs(new Set());
  }, [center]);
  const reach = useLineageReach({ graph, center, steps, sets, mapping, showMetrics, showExternal, cardFilter, selected, openGroups });
  // A mapping link lights up the join rows it passes through.
  const path = useMemo(() => {
    if (!selected) return null;
    const pathClosure = closure(graph, selectionNodes(graph, selected));
    for (const i of pathClosure.edges) for (const viaNode of graph.edges[i].via ?? []) pathClosure.nodes.add(viaNode);
    return pathClosure;
  }, [graph, selected]);
  const [query, setQuery] = useState('');
  const results = useMemo(() => findAssets(graph, query), [graph, query]);
  const { why, listRows, rowsByCard } = useLineageRows({ graph, reach, path, results, openColumns, paneHeight: stageSize.height });
  const lines = useLineageLines({ graph, reach, rowsByCard, path, splitPairs });
  const isolated = lines.length === 0 && reach.cards.size <= 1;
  // An unmapped concept in a populated graph still has a badge and details to inspect.
  const emptyCanvas = isolated && (!mapping || graph.edges.length === 0);
  const { allLayoutCards, minimumZoom, cardHeights, framedCards, layoutCardsRef, layoutKey, result, busy } = useLineageGeometry({
    graph,
    reach,
    rowsByCard,
    openColumns,
    why,
    listRows,
    overview,
    stageSize,
    center,
    lines,
  });
  const { sizeFor, recordSizes } = useMeasuredNodeSizes();
  const select = useCallback(
    (id: string) => {
      setSelected(previous => (previous === id ? '' : id));
      if (overview && pathInDialog) setPathOpen(true);
    },
    [overview, pathInDialog],
  );
  // Expand / Collapse / Full pierce, recorded on the trail.
  const record = (set: ReturnType<typeof registerSet>, name: string) =>
    dispatch({
      type: 'push',
      step: { doc: graph.contract, center, name, kind: 'expand', set: set.id },
    });
  const labelOf = (id: string) => nodeLabel(graph, id);
  const expand = (cid: string) => {
    const neighbourhood = reachOf(graph, cid, 1);
    const nodes = [...neighbourhood.cards].filter(card => card !== cid && (mapping || graph.cards.get(card)?.kind === 'object' || graph.cards.get(card)?.kind === 'external'));
    record(
      registerSet({
        kind: 'expand',
        from: cid,
        direction: 'both',
        nodes,
        edges: [],
        frontier: {},
        total: nodes.length,
        budget: nodes.length,
      }),
      `expanded ${labelOf(cid)}`,
    );
  };
  const collapse = (cid: string) => {
    const target = reach.expandedBy.get(cid);
    if (target)
      record(
        registerSet({
          kind: 'collapse',
          from: cid,
          target,
          direction: 'both',
          nodes: [],
          edges: [],
          frontier: {},
          total: 0,
          budget: 0,
        }),
        `collapsed ${labelOf(cid)}`,
      );
  };
  const [direction, setDirection] = useRecordedState<Direction>(`${historyKey}.direction`, 'both');
  const { piercing, stopPierce, fullPierce } = useLineagePierce({ graph, center, selected, pierceFromCenter, direction, actionHistory, record, labelOf });
  const lastSet = reach.active.at(-1);
  // A selected column is named by its last path segment; a selected card by its label.
  const selectedLabel = labelOf(selected);
  const pierceOriginLabel = selected && !pierceFromCenter ? selectedLabel : labelOf(center);
  const changeHops = (count: number) => {
    stopPierce();
    setSteps(count);
    if (sets.length) dispatch({ type: 'reset', step: { doc: graph.contract, center, name: labelOf(center) } });
  };
  const currentIsExpansion = currentStep(walk)?.kind === 'expand';
  const flow = useRef<ReactFlowInstance<any, any> | null>(null);
  const { anchoredCard, keepOnScreen } = useCardAnchor(flow, result?.key);
  const nodes = useLineageNodes({
    graph,
    result,
    reach,
    rowsByCard,
    openColumns,
    why,
    listRows,
    selected,
    path,
    center,
    select,
    walkTo,
    onOpenAsset,
    groupOf,
    mapping,
    onFinding,
    sets,
    cardHeights,
    overview,
    sizeFor,
    keepOnScreen,
    setOpenColumns,
    setOpenGroups,
    expand,
    collapse,
  });
  const edges = useLineageEdges({ result, mapping, overview, allLayoutCards, cardHeights, openColumns, lines, graph, path });
  const { fitAll, framedOnly, releaseFrame } = useLineageViewport({
    flow,
    anchoredCard,
    stage,
    layoutCardsRef,
    fullscreen,
    result,
    layoutKey,
    nodes,
    stageSize,
    center,
    steps,
    overview,
    onOverview: setOverview,
    framedCards,
    reach,
    lastSet,
    path,
  });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selected && !(e.target as HTMLElement).closest('dialog,input')) setSelected('');
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [selected]);
  const choose = (hit: { id: string; card: string }) => {
    setQuery('');
    setShowResults(false);
    if (hit.card !== center) walkTo(hit.card);
    if (hit.id !== hit.card) setTimeout(() => actionHistory.act('select', () => setSelected(hit.id)), 0);
  };
  const { summary, legendKinds, legendLines, foreignKeys } = useLineageSummary({ graph, reach, path, result, selected, mapping, lines });
  const centerCard = graph.cards.get(center);
  const selectedCard = selected ? graph.cards.get(cardOfNode(graph, selected)) : undefined;
  const unmatchedVerb = graph.unmatchedDatasets === 1 ? 'dataset reads' : 'datasets read';
  const centreName = centerCard?.label ?? 'the centre';
  // A line stands for declared relationships, so clicking it shows them: a line to a count card
  // opens that card, a bundled line splits into its separate lines, and a single line selects
  // its relationship, which highlights both columns and lists them under Selected path.
  const openLine = (_event: React.MouseEvent, edge: Edge) => {
    const groupEnd = [edge.source, edge.target].find(id => reach.groups.has(id));
    if (groupEnd) {
      // The group's members are laid out again, so the card at the other end holds its place.
      keepOnScreen(edge.source === groupEnd ? edge.target : edge.source);
      setOpenGroups(current => new Set([...current, groupEnd]));
      return;
    }
    if (edge.id.startsWith(BUNDLE_PREFIX)) {
      const pair = edge.id.slice(BUNDLE_PREFIX.length);
      if (overview) {
        // Name-only cards share one port, so the split needs their detailed rows.
        keepOnScreen(edge.source);
        releaseFrame();
        setOverview(false);
      }
      setSplitPairs(current => new Set([...current, pair]));
      return;
    }
    setSelected((edge.data as { from: string }).from);
  };
  function updateRepresentation(anchor: string = center) {
    const instance = flow.current;
    if (!instance) return;
    const compactNames = instance.getZoom() * CARD_NAME_PX < NAME_MIN_PX;
    if (compactNames === overview) return;
    keepOnScreen(anchor);
    setOverview(compactNames);
  }
  async function zoomCanvas(inward: boolean) {
    releaseFrame();
    const instance = flow.current;
    if (!instance) return;
    if (inward) await instance.zoomIn({ duration: 150 });
    else await instance.zoomOut({ duration: 150 });
    updateRepresentation();
  }
  function finishViewportMove(event: MouseEvent | TouchEvent | null) {
    if (!event) return;
    releaseFrame();
    const target = event.target instanceof Element ? event.target.closest('.lineage-card') : null;
    updateRepresentation(target?.getAttribute('data-id') ?? center);
  }
  function walkSelected(id: string) {
    setPathOpen(false);
    setSelected('');
    walkTo(id);
  }
  const selectedPathList =
    path && summary.length > 0 ? (
      <SelectedPath
        items={summary}
        selected={selected}
        onSelect={setSelected}
        selectedCard={selectedCard}
        onWalk={walkSelected}
        onNeighborhood={onNeighborhood}
        extra={selectionExtra?.(selected, path)}
      />
    ) : null;
  const visibleNodes = framedOnly ? nodes.map(node => ({ ...node, hidden: !framedOnly.has(node.id) })) : nodes;
  return (
    <section className={`lineage-view${compact ? ' compact' : ''}`} role="region" aria-label={ariaLabel}>
      <LineageToolbar
        busy={busy}
        mapping={mapping}
        centreName={centreName}
        steps={steps}
        stepsDisabled={isolated}
        onSteps={setSteps}
        showMetrics={showMetrics}
        onToggleMetrics={() => setShowMetrics(shown => !shown)}
        showExternal={showExternal}
        onToggleExternal={() => setShowExternal(shown => !shown)}
        query={query}
        onQuery={setQuery}
        showResults={showResults}
        onShowResults={setShowResults}
        results={results}
        onChoose={choose}
        onFit={fitAll}
        direction={direction}
        onDirection={setDirection}
        piercing={piercing}
        onPierce={() => fullPierce()}
        onStopPierce={stopPierce}
        canUndo={currentIsExpansion}
        onUndo={actionHistory.back}
        pierceTitle={`Open every card on the path of ${pierceOriginLabel}`}
        toolbarExtra={toolbarExtra}
      />
      <LineageSubbar
        busy={busy}
        context={center !== initial ? `Lineage around ${centreName} (opened from ${graph.cards.get(initial)?.label ?? initial})` : undefined}
        viewportControls={<LineageViewportControls fullscreen={fullscreen} onZoomIn={() => void zoomCanvas(true)} onZoomOut={() => void zoomCanvas(false)} />}
        foreignKeys={foreignKeys}
        steps={steps}
        onHops={changeHops}
        actionHistory={actionHistory}
        walk={walk}
        dispatch={dispatch}
        showPathToggle={pathInDialog && !!selectedPathList}
        pathCount={summary.length}
        onOpenPath={() => setPathOpen(true)}
      />
      {lastSet?.kind === 'pierce' && currentStep(walk)?.set === lastSet.id && (
        <PierceBanner
          noun={['card', 'cards']}
          result={{
            shown: lastSet.nodes.length + 1,
            total: lastSet.total,
            maxStep: Math.max(0, ...Object.values(lastSet.steps ?? {})),
          }}
          budget={lastSet.budget}
          max={PIERCE_MAX}
          running={piercing}
          onStop={stopPierce}
          onFurther={() => fullPierce(Math.min(PIERCE_MAX, lastSet.budget + PIERCE_BUDGET))}
        />
      )}
      <div className="lineage-stage">
        <div className="lineage-flow" ref={stage}>
          <ReactFlow
            className={farZoom.className}
            style={farZoom.style}
            nodes={emptyCanvas ? [] : visibleNodes}
            edges={edges}
            onNodesChange={recordSizes}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onInit={i => {
              flow.current = i;
            }}
            onMoveEnd={finishViewportMove}
            onPaneClick={() => setSelected('')}
            onEdgeClick={openLine}
            minZoom={minimumZoom}
            maxZoom={1.6}
            nodesConnectable={false}
            proOptions={{ hideAttribution: false }}
            onlyRenderVisibleElements
          >
            <Background gap={22} size={1} />
            <MeasurementWatchdog />
            {farZoom.watcher}
          </ReactFlow>
          {!busy && lines.length === 0 && (
            <p className="lineage-empty" role="status">
              No linked assets for {centreName}.
            </p>
          )}
          {busy && !nodes.length && (
            <p className="lineage-busy" role="status">
              Laying out the lineage…
            </p>
          )}
        </div>
        {!pathInDialog && selectedPathList && (
          <aside className="lineage-path" role="region" aria-label="Selected path">
            <header>
              <strong>Selected path</strong>
              <button aria-label="Clear the selected path" onClick={() => setSelected('')}>
                <X size={13} />
              </button>
            </header>
            {selectedPathList}
          </aside>
        )}
      </div>
      <div className="lineage-foot">
        <LineageLegend kinds={legendKinds} lines={legendLines} keys={!mapping} tint={!!groupOf} bundles={lines.some(line => line.count > 1)} />
        {mapping ? (
          <small className="lineage-reading">
            Saved mapping · {reach.cards.size} reachable {reach.cards.size === 1 ? 'asset' : 'assets'} · {graph.cards.size} total {graph.cards.size === 1 ? 'asset' : 'assets'}
          </small>
        ) : (
          <small
            className="lineage-reading"
            title="Lines are matched by declared names: foreign keys as declared (drawn from the referenced column to the referencing one), semantic datasets whose source is a table's physical name or name, fields whose expressions read a column, and metrics over those fields. This is the workbench's reading, not part of ODCS or Ossie."
          >
            Links follow the names declared in this contract.
            {graph.unmatchedDatasets > 0 ? ` · ${graph.unmatchedDatasets} ${unmatchedVerb} none of this contract's tables` : ''}
          </small>
        )}
      </div>
      {pathInDialog && pathOpen && selectedPathList && (
        <Modal
          title="Selected path"
          size="narrow"
          onCancel={() => setPathOpen(false)}
          footer={
            <>
              <button onClick={() => setSelected('')}>Clear path</button>
              <button className="primary" onClick={() => setPathOpen(false)}>
                Done
              </button>
            </>
          }
        >
          <div role="region" aria-label="Selected path">
            {selectedPathList}
          </div>
        </Modal>
      )}
    </section>
  );
}
