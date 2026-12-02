import { ChevronDown } from 'lucide-react';
import { BreakableName } from '../../shared/projects/BreakableName';
import type { ProjectInfo } from './api';
import { MenuButton } from './Menu';
import './project-picker.css';

/** Selects a project through the shared menu while keeping its complete name visible. */
export function ProjectPicker({ projects, value, onChange, label = 'Project' }: { projects: ProjectInfo[]; value: string; onChange: (value: string) => void; label?: string }) {
  const selected = projects.find(project => project.slug === value);
  return (
    <MenuButton
      ariaLabel={label}
      menuLabel={label}
      className="project-picker"
      popupClassName="project-picker-options"
      align="start"
      matchButtonWidth
      label={
        <span className="project-picker-name">
          <BreakableName name={selected?.name ?? 'Choose a project'} />
        </span>
      }
      icon={<ChevronDown aria-hidden="true" />}
      items={projects.map(project => ({ label: project.name, run: () => onChange(project.slug) }))}
    />
  );
}
