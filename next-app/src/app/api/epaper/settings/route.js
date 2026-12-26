import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import dbConnect from '@/lib/mongodb';
import EpaperSettings from '@/models/EpaperSettings';
import { getAuthUser } from '@/utils/auth';
import { normalizeSettings } from '@/components/epaper/settings';

// E-paper layout settings: anyone may read them, only a signed-in admin may change them.
export async function GET() {
    try {
        await dbConnect();
        const doc = await EpaperSettings.findOne({ key: 'main' }).lean();
        return NextResponse.json(normalizeSettings(doc?.settings));
    } catch (err) {
        return NextResponse.json({ message: 'Server error' }, { status: 500 });
    }
}

export async function PUT(request) {
    const authAdmin = await getAuthUser();
    if (!authAdmin) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    try {
        await dbConnect();
        const body = await request.json();
        const settings = normalizeSettings(body);
        await EpaperSettings.findOneAndUpdate(
            { key: 'main' },
            { settings, updatedBy: String(authAdmin.username || authAdmin.id || '') },
            { upsert: true, new: true, setDefaultsOnInsert: true },
        );
        revalidatePath('/epaper', 'page');
        return NextResponse.json(settings);
    } catch (err) {
        return NextResponse.json({ message: 'Server error', error: err.message }, { status: 500 });
    }
}
