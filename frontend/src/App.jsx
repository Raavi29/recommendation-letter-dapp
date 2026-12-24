import { useState } from 'react';
import { BrowserProvider, Contract } from 'ethers';
import { CONTRACT_ADDRESS, CONTRACT_ABI, STATUS } from './contract';

export default function App() {
  const [account, setAccount] = useState(null);
  const [form, setForm] = useState({ name: '', course: '', email: '' });
  const [lookupId, setLookupId] = useState('');
  const [student, setStudent] = useState(null);
  const [message, setMessage] = useState('');

  // ethers v6: get a signer-bound contract from MetaMask's injected provider.
  async function getContract() {
    if (!window.ethereum) throw new Error('MetaMask is not installed');
    const provider = new BrowserProvider(window.ethereum);
    const signer = await provider.getSigner();
    return new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
  }

  async function connect() {
    try {
      const [addr] = await window.ethereum.request({ method: 'eth_requestAccounts' });
      setAccount(addr);
      setMessage('');
    } catch (e) {
      setMessage(e.message);
    }
  }

  async function run(label, fn) {
    try {
      setMessage(`${label}…`);
      await fn();
      setMessage(`${label} ✓`);
    } catch (e) {
      setMessage(`${label} failed: ${e.reason || e.message}`);
    }
  }

  const addStudent = () =>
    run('Add student', async () => {
      const c = await getContract();
      const tx = await c.addStudent(form.name, form.course, form.email);
      await tx.wait();
      setForm({ name: '', course: '', email: '' });
    });

  const requestRec = () =>
    run('Request recommendation', async () => {
      const c = await getContract();
      await (await c.requestRecommendation(lookupId)).wait();
    });

  const approveRec = () =>
    run('Approve recommendation', async () => {
      const c = await getContract();
      await (await c.approveRecommendation(lookupId)).wait();
    });

  const viewStudent = () =>
    run('View student', async () => {
      const c = await getContract();
      const s = await c.getStudent(lookupId);
      setStudent({
        name: s.name, course: s.course, email: s.email,
        status: STATUS[Number(s.status)], approvedBy: s.approvedBy,
      });
    });

  return (
    <div style={{ maxWidth: 640, margin: '2rem auto', fontFamily: 'system-ui' }}>
      <h1>Letter of Recommendation DApp</h1>
      {account ? (
        <p>Connected: <code>{account}</code></p>
      ) : (
        <button onClick={connect}>Connect MetaMask</button>
      )}

      <h2>Add student</h2>
      <input placeholder="Name" value={form.name}
             onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <input placeholder="Course" value={form.course}
             onChange={(e) => setForm({ ...form, course: e.target.value })} />
      <input placeholder="Email" value={form.email}
             onChange={(e) => setForm({ ...form, email: e.target.value })} />
      <button onClick={addStudent}>Add</button>

      <h2>By student ID</h2>
      <input placeholder="Student ID" value={lookupId}
             onChange={(e) => setLookupId(e.target.value)} />
      <button onClick={requestRec}>Request</button>
      <button onClick={approveRec}>Approve</button>
      <button onClick={viewStudent}>View</button>

      {student && (
        <div style={{ marginTop: '1rem', padding: '1rem', border: '1px solid #ccc' }}>
          <p><strong>{student.name}</strong> — {student.course}</p>
          <p>{student.email}</p>
          <p>Status: {student.status}</p>
          <p>Approved by: {student.approvedBy}</p>
        </div>
      )}

      {message && <p style={{ marginTop: '1rem', color: '#555' }}>{message}</p>}
    </div>
  );
}
