// Recuadro de totales (panel de Bootstrap 3)
export default function Stat({ label, value, tipo = 'info', col = 'col-sm-4' }) {
  return (
    <div className={col}>
      <div className={`panel panel-${tipo}`}>
        <div className="panel-heading"><h3 className="panel-title">{label}</h3></div>
        <div className="panel-body text-center"><h3 style={{ margin: 0 }}>{value}</h3></div>
      </div>
    </div>
  );
}
