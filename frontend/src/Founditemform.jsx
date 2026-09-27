import ReportItemForm from './ReportItemForm';

const FoundItemForm = ({ onBack, onSwitchToLost, onDone }) => (
  <ReportItemForm type="found" onBack={onBack} onSwitch={onSwitchToLost} onDone={onDone} />
);

export default FoundItemForm;
