import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { PROJECT_TYPE_LABELS } from '../../lib/format';
import type { ProjectSummary, ProjectType } from '../../types/domain';
import { Button, Dialog, FieldLabel, Input, Select, Textarea } from '../ui/Primitives';

interface ProjectFormDialogProps {
  open: boolean;
  onClose: () => void;
  editingProject?: ProjectSummary | null;
  onSubmit: (values: {
    name: string;
    description: string;
    problemStatement: string;
    type: ProjectType;
  }) => Promise<void>;
}

export function ProjectFormDialog({
  open,
  onClose,
  editingProject,
  onSubmit,
}: ProjectFormDialogProps) {
  const [name, setName] = useState('');
  const [type, setType] = useState<ProjectType>('algorithm');
  const [description, setDescription] = useState('');
  const [problemStatement, setProblemStatement] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingProject) {
      setName(editingProject.name);
      setType(editingProject.type);
      setDescription(editingProject.description);
      setProblemStatement(editingProject.problemStatement);
    } else {
      setName('');
      setType('algorithm');
      setDescription('');
      setProblemStatement('');
    }
  }, [open, editingProject]);

  const handleForm = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Project name must be at least 2 characters.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        name: name.trim(),
        type,
        description: description.trim(),
        problemStatement: problemStatement.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save project.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editingProject ? 'Edit project' : 'Create new project'}
      description={
        editingProject
          ? 'Update project details or refine the problem statement.'
          : 'Define the problem clearly so both your logic plan and AI reviews stay grounded.'
      }
      maxWidth="max-w-xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="project-form" loading={saving}>
            {editingProject ? 'Save changes' : 'Create project'}
          </Button>
        </>
      }
    >
      <form id="project-form" onSubmit={handleForm} className="space-y-4">
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <FieldLabel htmlFor="prj-name" label="Project name" required />
            <Input
              id="prj-name"
              placeholder="e.g., Binary Search Finder"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              required
            />
          </div>
          <div>
            <FieldLabel htmlFor="prj-type" label="Category" />
            <Select
              id="prj-type"
              value={type}
              onChange={(e) => setType(e.target.value as ProjectType)}
            >
              {(Object.keys(PROJECT_TYPE_LABELS) as ProjectType[]).map((key) => (
                <option key={key} value={key}>
                  {PROJECT_TYPE_LABELS[key]}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="prj-desc" label="Short summary" hint="Optional" />
          <Input
            id="prj-desc"
            placeholder="One-line goal of this learning project"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={400}
          />
        </div>

        <div>
          <FieldLabel
            htmlFor="prj-problem"
            label="Problem statement & constraints"
            hint="Used by Logic & Pseudocode Review"
          />
          <Textarea
            id="prj-problem"
            rows={5}
            placeholder="Describe expected inputs, outputs, rules, and edge cases..."
            value={problemStatement}
            onChange={(e) => setProblemStatement(e.target.value)}
            maxLength={4000}
          />
        </div>

        {error && (
          <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-lg px-3 py-2">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}
