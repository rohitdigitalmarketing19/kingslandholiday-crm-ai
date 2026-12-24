import { Router, Request, Response } from 'express';
import { asyncRouter } from '../utils/asyncRouter';
import {
  listBankCashEntries,
  createBankCashEntry,
  updateBankCashEntry,
  softDeleteBankCashEntry,
  searchLeadsForAccounts,
  searchHotelsForAccounts,
} from '../controllers/accountsController';

const router = asyncRouter(Router());

function getActor(res: Response) {
  const user = res.locals.user || {};
  return {
    id: String(user.id || ''),
    name: String(user.name || user.email || 'Unknown'),
  };
}

router.get('/bank-cash', async (req: Request, res: Response) => {
  try {
    const result = await listBankCashEntries({
      dateFrom: req.query.dateFrom as string | undefined,
      dateTo: req.query.dateTo as string | undefined,
      entryType: req.query.entryType as string | undefined,
      bankCash: req.query.bankCash as string | undefined,
      search: req.query.search as string | undefined,
    });
    res.json(result);
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.status ? err.message : 'Failed to load Bank & Cash entries.' });
  }
});

router.post('/bank-cash', async (req: Request, res: Response) => {
  try {
    const created = await createBankCashEntry(req.body, getActor(res));
    res.status(201).json(created);
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.status ? err.message : 'Failed to create Bank & Cash entry.' });
  }
});

router.put('/bank-cash/:id', async (req: Request, res: Response) => {
  try {
    const updated = await updateBankCashEntry(req.params.id as string, req.body, getActor(res));
    res.json(updated);
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.status ? err.message : 'Failed to update Bank & Cash entry.' });
  }
});

router.delete('/bank-cash/:id', async (req: Request, res: Response) => {
  try {
    const result = await softDeleteBankCashEntry(req.params.id as string, getActor(res));
    res.json(result);
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.status ? err.message : 'Failed to delete Bank & Cash entry.' });
  }
});

router.get('/lookups/leads', async (req: Request, res: Response) => {
  try {
    res.json(await searchLeadsForAccounts((req.query.q as string) || ''));
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to search customer trips.' });
  }
});

router.get('/lookups/hotels', async (req: Request, res: Response) => {
  try {
    res.json(await searchHotelsForAccounts((req.query.q as string) || ''));
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to search hotels.' });
  }
});

export default router;
