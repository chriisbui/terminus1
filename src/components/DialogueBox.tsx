import { MessageSquare, Radio } from 'lucide-react';
import { useEffect, useState } from 'react';
import { resolveCharacter, subscribeCharacters } from '../game/charactersStore';
import { ActiveChoicePrompt, DialogueLine } from '../game/types';
import { CharacterAvatar } from './CharacterAvatar';

interface DialogueBoxProps {
  dialogue: DialogueLine | null;
  remaining: number;
  choicePrompt: ActiveChoicePrompt | null;
  onNext: () => void;
  onChoose: (choiceId: string) => void;
}

export function DialogueBox({
  dialogue,
  remaining,
  choicePrompt,
  onNext,
  onChoose,
}: DialogueBoxProps) {
  const [, setCharTick] = useState(0);

  useEffect(() => {
    return subscribeCharacters(() => setCharTick((t) => t + 1));
  }, []);

  if (choicePrompt) {
    const matchedChar = resolveCharacter(undefined, choicePrompt.title);
    return (
      <div className="absolute inset-x-0 bottom-4 z-30 flex justify-center px-4 pointer-events-none">
        <div className="w-full max-w-2xl rounded-xl border border-amber-400/60 bg-[#0B1220]/95 backdrop-blur-xs shadow-2xl px-5 py-4 pointer-events-auto">
          <div className="flex items-start gap-3.5">
            {matchedChar && <CharacterAvatar character={matchedChar} size="md" />}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>{choicePrompt.title}</span>
                {matchedChar?.role && (
                  <span className="text-[11px] font-normal text-slate-400">
                    · {matchedChar.role}
                  </span>
                )}
              </div>

              <p className="mt-1.5 text-sm text-slate-100 leading-relaxed">
                {choicePrompt.description}
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                {choicePrompt.choices.map((ch, idx) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onChoose(ch.id)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-sky-500 hover:text-slate-950 hover:border-sky-400 text-xs font-semibold text-slate-100 transition-colors cursor-pointer"
                  >
                    <span className="font-mono-tabular text-[11px] opacity-75">{idx + 1}.</span>
                    <span>{ch.label}</span>
                    {ch.isPersuasion && ch.successRate !== undefined && (
                      <span className="font-mono-tabular text-[11px] opacity-80">
                        ({Math.round(ch.successRate * 100)}%)
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!dialogue) return null;

  const character = resolveCharacter(dialogue.characterId, dialogue.speaker);
  const displayName = character?.name || dialogue.speaker;
  const choices = dialogue.choices ?? [];
  const hasChoices = choices.length > 0;

  return (
    <div className="absolute inset-x-0 bottom-4 z-30 flex justify-center px-4 pointer-events-none">
      <div className="w-full max-w-2xl rounded-xl border border-sky-500/50 bg-[#0B1220]/95 backdrop-blur-xs shadow-2xl px-5 py-4 pointer-events-auto">
        <div className="flex items-start gap-3.5">
          <CharacterAvatar character={character} speaker={dialogue.speaker} size="md" />

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 min-w-0 text-xs font-semibold text-sky-400">
                <Radio className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{displayName}</span>
                {character?.role && (
                  <>
                    <span className="text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-400 font-normal truncate">{character.role}</span>
                  </>
                )}
                {remaining > 0 && !hasChoices && (
                  <>
                    <span className="text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-400 font-mono-tabular shrink-0">
                      +{remaining} queued
                    </span>
                  </>
                )}
              </div>

              {!hasChoices && (
                <button
                  type="button"
                  onClick={onNext}
                  className="px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {remaining > 0 || (dialogue.nextNodeId && dialogue.nextNodeId !== '__END__')
                    ? 'Next (Space)'
                    : 'Resume (Space)'}
                </button>
              )}
            </div>

            <p className="mt-1.5 text-sm text-slate-100 leading-relaxed">{dialogue.text}</p>

            {hasChoices && (
              <div className="mt-3 flex flex-col gap-1.5">
                {choices.map((ch, idx) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onChoose(ch.id)}
                    className="w-full text-left flex items-center gap-2.5 px-3 py-2 rounded-lg border border-slate-700/90 bg-slate-900/90 hover:bg-sky-500 hover:text-slate-950 hover:border-sky-400 text-xs font-semibold text-slate-100 transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-slate-800 text-sky-300 font-mono-tabular text-[11px] shrink-0">
                      {idx + 1}
                    </span>
                    <span className="flex-1">{ch.label}</span>
                    {ch.isPersuasion && ch.successRate !== undefined && (
                      <span className="font-mono-tabular text-[11px] opacity-80 shrink-0">
                        ({Math.round(ch.successRate * 100)}%)
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
