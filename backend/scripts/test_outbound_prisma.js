const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

prisma.$on('query', (e) => {
  console.log('SQL:', e.query);
  console.log('Params:', e.params);
});

async function run(){
  try{
    const res = await prisma.outboundEmail.findMany({
      where: { status: 'pending' },
      include: { email_account: true },
      take: 5
    });
    console.log('RESULT:', res.length);
  }catch(err){
    console.error('ERROR:', err.message);
    if (err.meta) console.error('META:', err.meta);
    console.error(err.stack);
  }finally{
    await prisma.$disconnect();
  }
}

run();
