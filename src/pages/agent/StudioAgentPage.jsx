import React from 'react';
import { VoiceAssistantWidget } from '../../components/assistant/VoiceAssistantWidget';

/**
 * Full-page Studio AI Agent workspace accessible from the main sidebar (/agent).
 * Uses the same live backend-connected VoiceAssistantWidget in `mode="page"`.
 */
export function StudioAgentPage() {
  return (
    <div className="sa-page-host">
      <VoiceAssistantWidget mode="page" />
    </div>
  );
}

export default StudioAgentPage;
