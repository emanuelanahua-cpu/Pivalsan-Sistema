import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { money, ESTADO_PAGO_LABEL } from '../lib/format.js';

export default function Pagos() {
  const [pedidos, setPedidos] = useState([]);
  const [metodos, setMetodos] = useState([]);
  const [pedidoId, setPedidoId] = useState('');
  const [metodoId, setMetodoId] = useState('');
  const [monto, setMonto] = useState('');
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState('');

  const cargar = async () => {
    const [ped, met] = await Promise.all([api.get('/pedidos'), api.get('/metodos-pago')]);
    setPedidos(ped.filter((p) => p.estado_pago !== 'pagado_completo'));
    setMetodos(met);
  };
  useEffect(() => { cargar(); }, []);

  const registrarPago = async (e) => {
    e.preventDefault();
    setError(''); setResultado(null);
    try {
      const data = await api.post('/pagos', { pedido_id: Number(pedidoId), metodo_pago_id: Number(metodoId), usuario_id: 1, monto: Number(monto) });
      setResultado(data);
      setMonto('');
      cargar();
    } catch (err) { setError(err.message); }
  };

  return (
    <>
      <div className="page-header"><h1>Registrar pago / adelanto</h1></div>
      <div className="panel panel-default">
        <div className="panel-body">
          <form className="form-horizontal" onSubmit={registrarPago}>
            <div className="form-group">
              <label className="col-sm-2 control-label">Pedido</label>
              <div className="col-sm-6">
                <select className="form-control" value={pedidoId} onChange={(e) => setPedidoId(e.target.value)} required>
                  <option value="">-- Pedido pendiente --</option>
                  {pedidos.map((p) => <option key={p.pedido_id} value={p.pedido_id}>#{p.pedido_id} – {p.cliente} (saldo {money(p.saldo)})</option>)}
                </select>
              </div>
            </div>
            <div className="form-group">
              <label className="col-sm-2 control-label">Método de pago</label>
              <div className="col-sm-6">
                <select className="form-control" value={metodoId} onChange={(e) => setMetodoId(e.target.value)} required>
                  <option value="">-- Método de pago --</option>
                  {metodos.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                </select>
              </div>
            </div>
            <div className="form-group">
              <label className="col-sm-2 control-label">Monto</label>
              <div className="col-sm-3">
                <div className="input-group">
                  <span className="input-group-addon">S/</span>
                  <input type="number" step="0.01" className="form-control" value={monto} onChange={(e) => setMonto(e.target.value)} required />
                </div>
              </div>
            </div>
            <div className="form-group">
              <div className="col-sm-offset-2 col-sm-8">
                <button type="submit" className="btn btn-success btn-lg"><i className="glyphicon glyphicon-ok"></i> Registrar</button>
              </div>
            </div>
          </form>
        </div>
      </div>
      {error && <div className="alert alert-danger">{error}</div>}
      {resultado && (
        <div className="alert alert-success">
          Pedido #{resultado.pedido_id}: pagado {money(resultado.total_pagado)} de {money(resultado.total)} → <strong>{ESTADO_PAGO_LABEL[resultado.estado_pago] || resultado.estado_pago}</strong>
        </div>
      )}
    </>
  );
}
