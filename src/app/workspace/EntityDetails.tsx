import { BranchControl } from '../item-diff/BranchControl';
import { ItemChangeAnnotation } from '../item-diff/ItemChangeAnnotation';
/** Presentation and event handling for entity details. */
import { Box, Braces, FileCode, Focus, Pencil, Plus, Trash2 } from 'lucide-react';
import React from 'react';
import type { Path } from '../../shared/edit/item-model';
import { type ItemKind } from '../../shared/edit/item-model';
import type { Entity } from '../../shared/core/model';
import { editEntity } from '../../shared/core/model';
import type { Doc } from '../projects/api';
import { TrafficBadge } from '../usage/TrafficBadge';
import { childAddressText, entityAddressText, relationshipAddressText } from '../usage/usage-addresses';
import { ItemSections } from './ItemSections';
import type { ItemTarget, RdfTarget, ValidatedModel } from './types';

type Props = {
  entity: Entity;
  showNeighborhood: (id?: string | undefined) => void;
  rdfTarget: (entity: Entity) => RdfTarget | null;
  setRdfEditing: React.Dispatch<React.SetStateAction<RdfTarget | null>>;
  setRdfDeleting: React.Dispatch<React.SetStateAction<RdfTarget | null>>;
  entityTarget: (entity: Entity) => ItemTarget | null;
  setEditing: React.Dispatch<React.SetStateAction<ItemTarget | null>>;
  setAdding: React.Dispatch<
    React.SetStateAction<{
      docId: string;
      kind?: ItemKind | undefined;
      owner?: Path | undefined;
      preset?: Record<string, any> | undefined;
    } | null>
  >;
  setDeleting: React.Dispatch<React.SetStateAction<ItemTarget | null>>;
  setSource: React.Dispatch<React.SetStateAction<string>>;
  source: string;
  current: Doc | null;
  relatedDocuments: Doc[];
  openDocument: (doc: Doc) => boolean;
  model: ValidatedModel;
  setSelectedEdge: React.Dispatch<React.SetStateAction<string>>;
  setSelected: React.Dispatch<React.SetStateAction<string>>;
  setDefinition: React.Dispatch<React.SetStateAction<{ title: string; value: unknown } | null>>;
};
/** Renders entity details. */
export function EntityDetails({
  entity,
  showNeighborhood,
  rdfTarget,
  setRdfEditing,
  setRdfDeleting,
  entityTarget,
  setEditing,
  setAdding,
  setDeleting,
  setSource,
  source,
  current,
  relatedDocuments,
  openDocument,
  model,
  setSelectedEdge,
  setSelected,
  setDefinition,
}: Props) {
  const editTarget = entityTarget(entity);
  const inlineTarget = editTarget?.docId === current?.id ? editTarget : null;
  function handleTextareaChange(event: React.ChangeEvent<HTMLTextAreaElement, HTMLTextAreaElement>) {
    if (inlineTarget) setSource(editEntity(source, inlineTarget.path, event.target.value, current?.filename));
  }

  function handleViewDefinitionClick() {
    return setDefinition({
      title: `Definition of ${entity.name}`,
      value: entity.definition,
    });
  }

  return (
    <>
      <div className="entity-icon">
        <Box />
      </div>
      <h2>{entity.name}</h2>
      <ItemChangeAnnotation document={current} item={entity} />
      {current && 'address' in entity && <BranchControl name={entity.name} dirty={source !== current.source} />}
      <button className="inspect-neighborhood" onClick={() => showNeighborhood(entity.id)}>
        <Focus size={14} />
        Explore neighborhood
      </button>
      <div className="badge">{entity.kind}</div>
      <TrafficBadge address={entityAddressText(entity)} />
      {entity.imported && (
        <dl className="mesh-imported-details">
          <dt>Imported from</dt>
          <dd>
            {entity.imported.project} / {entity.imported.ontology}
          </dd>
          <dt>Published version</dt>
          <dd>{entity.imported.version}</dd>
        </dl>
      )}
      {(() => {
        const rdfItem = rdfTarget(entity);
        if (rdfItem)
          return (
            <div className="inspector-actions">
              <button className="primary" onClick={() => setRdfEditing(rdfItem)} aria-label={`Edit ${entity.name}`} title="Edit (E)">
                <Pencil size={13} />
                Edit
              </button>
              <button className="destructive" onClick={() => setRdfDeleting(rdfItem)} aria-label={`Delete ${entity.name}`}>
                <Trash2 size={13} />
                Delete
              </button>
            </div>
          );
        return null;
      })()}
      {(() => {
        function getChildCreationAction() {
          if (!targetValue) return null;
          if (targetValue.kind === 'concept') {
            return {
              kind: 'ontology-relationship' as ItemKind,
              owner: targetValue.path,
              label: 'Add relationship',
            };
          }
          if (targetValue.kind === 'dataset') {
            return {
              kind: 'join' as ItemKind,
              preset: { from: entity.name },
              label: 'Add relationship',
            };
          }
          if (targetValue.kind === 'odcs-object') {
            return {
              kind: 'odcs-property' as ItemKind,
              owner: targetValue.path,
              label: 'Add property',
            };
          }
          return null;
        }

        function handleAddChildClick() {
          if (targetValue == null || add == null) return;

          return setAdding({
            docId: targetValue.docId,
            kind: add.kind,
            owner: add.owner,
            preset: add.preset,
          });
        }

        const targetValue = entityTarget(entity);
        if (!targetValue) return null;
        const add = getChildCreationAction();
        return (
          <div className="inspector-actions">
            <button className="primary" onClick={() => setEditing(targetValue)} aria-label={`Edit ${entity.name}`} title="Edit (E)">
              <Pencil size={13} />
              Edit
            </button>
            {add && (
              <button onClick={handleAddChildClick}>
                <Plus size={13} />
                {add.label}
              </button>
            )}
            <button className="destructive" onClick={() => setDeleting(targetValue)} aria-label={`Delete ${entity.name}`}>
              <Trash2 size={13} />
              Delete
            </button>
          </div>
        );
      })()}
      {entity.readOnlyForm ? (
        <p className="hint">
          {entity.description ||
            (entity.imported && 'Edit this concept in its provider ontology.') ||
            (rdfTarget(entity) ? 'Edit its statements with Edit; the file keeps its serialization and layout.' : 'A blank node is edited with the resource that contains it.')}
        </p>
      ) : (
        <label>
          Description
          <textarea value={entity.description} readOnly={!inlineTarget} onChange={handleTextareaChange} />
        </label>
      )}
      {relatedDocuments.length > 0 && (
        <>
          <div className="section-label">SHARED REFERENCES</div>
          {relatedDocuments.map(relatedDocument => (
            <button className="document" key={relatedDocument.id} onClick={() => openDocument(relatedDocument)}>
              <FileCode size={14} />
              {relatedDocument.filename}
            </button>
          ))}
        </>
      )}
      <div className="section-label">RELATIONSHIPS</div>
      <div className="related-edges">
        {model?.edges
          .filter(e => e.source === entity.id || e.target === entity.id)
          .map(edge => {
            function handleAddChildClick2() {
              setSelectedEdge(edge.id);
              setSelected('');
            }
            return (
              <React.Fragment key={edge.id}>
                <button onClick={handleAddChildClick2}>
                  <span>{edge.label}</span>
                  <small>{model.entities.find(n => n.id === (edge.source === entity.id ? edge.target : edge.source))?.name}</small>
                </button>
                <TrafficBadge compact address={edge.source === entity.id ? relationshipAddressText(edge) : undefined} />
              </React.Fragment>
            );
          })}
      </div>
      {(() => {
        const target = entityTarget(entity);
        if (!target) return null;
        const selectConcept = (name: string) => {
          const found = model?.entities.find(candidate => candidate.name === name);
          if (found) setSelected(found.id);
        };
        return <ItemSections target={target} dirty={!!current && source !== current.source} openConcept={selectConcept} removeRelationship={setDeleting} />;
      })()}
      {entity.definition && (
        <button className="view-definition" onClick={handleViewDefinitionClick}>
          <Braces size={13} />
          View definition
        </button>
      )}
      {entity.fields.length > 0 && (
        <>
          <div className="section-label">FIELDS</div>
          {entity.fields.map((field, i) => (
            <React.Fragment key={i}>
              <div className="field">{field}</div>
              <TrafficBadge compact address={entity.kind === 'Dataset' ? childAddressText(entity, 'field', field) : undefined} />
            </React.Fragment>
          ))}
        </>
      )}
      <p className="hint">Edit all properties and relationships in the Source tab. Save to persist changes.</p>
    </>
  );
}
