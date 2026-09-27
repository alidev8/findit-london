import ReportItemForm from './ReportItemForm';

const LostItemForm = ({ onBack, onSwitchToFound, onDone }) => (
  <ReportItemForm type="lost" onBack={onBack} onSwitch={onSwitchToFound} onDone={onDone} />
);

export default LostItemForm;
