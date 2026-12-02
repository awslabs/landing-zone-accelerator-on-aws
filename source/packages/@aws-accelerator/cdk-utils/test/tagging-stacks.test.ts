import { describe, it, expect, afterEach, beforeAll, afterAll } from 'vitest';
import * as path from 'path';
import * as fs from 'fs';
import * as cdk from 'aws-cdk-lib';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { addAcceleratorTags } from '../lib/tagging-stacks';

describe('addAcceleratorTags', () => {
  it('adds Accelerator tag to S3 buckets', () => {
    const app = new cdk.App();
    const stack = new cdk.Stack(app, 'TestStack');

    new s3.Bucket(stack, 'Bucket');

    addAcceleratorTags(stack, 'aws', [], 'AWSAccelerator');

    const template = Template.fromStack(stack);
    template.hasResourceProperties('AWS::S3::Bucket', {
      Tags: Match.arrayWith([Match.objectLike({ Key: 'Accelerator', Value: 'AWSAccelerator' })]),
    });
  });

  it('does not throw when stack contains untaggable resources (e.g. EC2 Route)', () => {
    const app = new cdk.App();
    const stack = new cdk.Stack(app, 'UntagStack');

    const vpc = new ec2.Vpc(stack, 'Vpc', { natGateways: 0 });
    new ec2.CfnRoute(stack, 'Route', {
      routeTableId: vpc.publicSubnets[0].routeTable.routeTableId,
      destinationCidrBlock: '0.0.0.0/0',
      gatewayId: vpc.internetGatewayId!,
    });

    expect(() => addAcceleratorTags(stack, 'aws', [], 'AWSAccelerator')).not.toThrow();
  });

  it('skips TransitGateway tagging in non-aws partitions', () => {
    const app = new cdk.App();
    const stack = new cdk.Stack(app, 'GovStack');

    new ec2.CfnTransitGateway(stack, 'Tgw', {});

    addAcceleratorTags(stack, 'aws-us-gov', [], 'AWSAccelerator');

    const template = Template.fromStack(stack);
    const tgws = template.findResources('AWS::EC2::TransitGateway');

    for (const logicalId of Object.keys(tgws)) {
      expect(tgws[logicalId]['Properties']?.Tags).toBeUndefined();
    }
  });
});

describe('ACCELERATOR_ENABLE_TAG env variable', () => {
  const originalEnv = process.env['ACCELERATOR_ENABLE_TAG'];

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env['ACCELERATOR_ENABLE_TAG'];
    } else {
      process.env['ACCELERATOR_ENABLE_TAG'] = originalEnv;
    }
  });

  it('skips tagging for aws-iso partition when env var is not set', () => {
    delete process.env['ACCELERATOR_ENABLE_TAG'];
    const app = new cdk.App();
    const stack = new cdk.Stack(app, 'IsoStack');
    new s3.Bucket(stack, 'Bucket');

    addAcceleratorTags(stack, 'aws-iso', [], 'AWSAccelerator');

    const template = Template.fromStack(stack);
    template.hasResourceProperties(
      'AWS::S3::Bucket',
      Match.objectLike({
        Tags: Match.absent(),
      }),
    );
  });

  it('skips tagging for aws-iso-b partition when env var is not set', () => {
    delete process.env['ACCELERATOR_ENABLE_TAG'];
    const app = new cdk.App();
    const stack = new cdk.Stack(app, 'IsoBStack');
    new s3.Bucket(stack, 'Bucket');

    addAcceleratorTags(stack, 'aws-iso-b', [], 'AWSAccelerator');

    const template = Template.fromStack(stack);
    template.hasResourceProperties(
      'AWS::S3::Bucket',
      Match.objectLike({
        Tags: Match.absent(),
      }),
    );
  });

  it('applies tags for aws-iso partition when ACCELERATOR_ENABLE_TAG is true', () => {
    process.env['ACCELERATOR_ENABLE_TAG'] = 'true';
    const app = new cdk.App();
    const stack = new cdk.Stack(app, 'IsoEnabledStack');
    new s3.Bucket(stack, 'Bucket');

    addAcceleratorTags(stack, 'aws-iso', [], 'AWSAccelerator');

    const template = Template.fromStack(stack);
    template.hasResourceProperties('AWS::S3::Bucket', {
      Tags: Match.arrayWith([Match.objectLike({ Key: 'Accelerator', Value: 'AWSAccelerator' })]),
    });
  });

  it('applies tags for aws-iso-b partition when ACCELERATOR_ENABLE_TAG is true', () => {
    process.env['ACCELERATOR_ENABLE_TAG'] = 'true';
    const app = new cdk.App();
    const stack = new cdk.Stack(app, 'IsoBEnabledStack');
    new s3.Bucket(stack, 'Bucket');

    addAcceleratorTags(stack, 'aws-iso-b', [], 'AWSAccelerator');

    const template = Template.fromStack(stack);
    template.hasResourceProperties('AWS::S3::Bucket', {
      Tags: Match.arrayWith([Match.objectLike({ Key: 'Accelerator', Value: 'AWSAccelerator' })]),
    });
  });

  it('does not override partition check when ACCELERATOR_ENABLE_TAG is not "true"', () => {
    process.env['ACCELERATOR_ENABLE_TAG'] = 'false';
    const app = new cdk.App();
    const stack = new cdk.Stack(app, 'IsoFalseStack');
    new s3.Bucket(stack, 'Bucket');

    addAcceleratorTags(stack, 'aws-iso', [], 'AWSAccelerator');

    const template = Template.fromStack(stack);
    template.hasResourceProperties(
      'AWS::S3::Bucket',
      Match.objectLike({
        Tags: Match.absent(),
      }),
    );
  });
});

describe('CustomResourceProvider tagging', () => {
  const handlerDir = path.join(__dirname, 'handler');
  const handlerFile = path.join(handlerDir, 'index.js');

  beforeAll(() => {
    fs.mkdirSync(handlerDir, { recursive: true });
    fs.writeFileSync(handlerFile, 'exports.handler = async () => ({ Status: "SUCCESS" });');
  });

  afterAll(() => {
    fs.rmSync(handlerDir, { recursive: true, force: true });
  });

  beforeAll(() => {
    fs.mkdirSync(handlerDir, { recursive: true });
    fs.writeFileSync(path.join(handlerDir, 'index.js'), 'exports.handler = async () => ({});');
  });

  afterAll(() => {
    fs.rmSync(handlerDir, { recursive: true, force: true });
  });

  it('tags CustomResourceProvider Lambda handler and Role', () => {
    const app = new cdk.App();
    const stack = new cdk.Stack(app, 'CrpStack');

    cdk.CustomResourceProvider.getOrCreateProvider(stack, 'Custom::TestResource', {
      codeDirectory: handlerDir,
      runtime: cdk.CustomResourceProviderRuntime.NODEJS_22_X,
    });

    addAcceleratorTags(stack, 'aws', [{ key: 'Env', value: 'Test' }], 'AWSAccelerator');

    const template = Template.fromStack(stack);

    // Verify the Lambda handler gets tag overrides
    template.hasResource('AWS::Lambda::Function', {
      Properties: Match.objectLike({
        Tags: Match.arrayWith([
          Match.objectLike({ Key: 'Accelerator', Value: 'AWSAccelerator' }),
          Match.objectLike({ Key: 'Env', Value: 'Test' }),
        ]),
      }),
    });

    // Verify the IAM Role gets tag overrides
    template.hasResource('AWS::IAM::Role', {
      Properties: Match.objectLike({
        Tags: Match.arrayWith([
          Match.objectLike({ Key: 'Accelerator', Value: 'AWSAccelerator' }),
          Match.objectLike({ Key: 'Env', Value: 'Test' }),
        ]),
      }),
    });
  });
});

describe('SecurityGroup tagging', () => {
  it('adds Accel-P tag to SecurityGroup resources', () => {
    const app = new cdk.App();
    const stack = new cdk.Stack(app, 'SgStack');

    const vpc = new ec2.Vpc(stack, 'Vpc', { natGateways: 0 });
    new ec2.SecurityGroup(stack, 'Sg', { vpc });

    addAcceleratorTags(stack, 'aws', [], 'AWSAccelerator');

    const template = Template.fromStack(stack);
    template.hasResourceProperties('AWS::EC2::SecurityGroup', {
      Tags: Match.arrayWith([
        Match.objectLike({ Key: 'Accel-P', Value: 'AWSAccelerator' }),
        Match.objectLike({ Key: 'Accelerator', Value: 'AWSAccelerator' }),
      ]),
    });
  });
});

describe('resource-level tag precedence over global tags', () => {
  it('lets a resource-level tag override a global tag with the same key', () => {
    const app = new cdk.App();
    const stack = new cdk.Stack(app, 'PrecedenceStack');

    // Resource-level tag applied directly on the CfnResource (as network-config.yaml does via the tags property)
    new ec2.CfnVPC(stack, 'Vpc', {
      cidrBlock: '10.0.0.0/16',
      tags: [
        { key: 'example:application', value: 'local-app' },
        { key: 'example:cost-centre', value: 'cc99999' },
      ],
    });

    // Global tags from global-config.yaml with colliding keys
    addAcceleratorTags(
      stack,
      'aws',
      [
        { key: 'example:application', value: 'global-app' },
        { key: 'example:cost-centre', value: 'cc00000' },
      ],
      'AWSAccelerator',
    );

    const template = Template.fromStack(stack);
    template.hasResourceProperties('AWS::EC2::VPC', {
      Tags: Match.arrayWith([
        Match.objectLike({ Key: 'example:application', Value: 'local-app' }),
        Match.objectLike({ Key: 'example:cost-centre', Value: 'cc99999' }),
      ]),
    });
    // The global values must have lost outright — neither should be rendered on the resource.
    template.hasResourceProperties('AWS::EC2::VPC', {
      Tags: Match.not(Match.arrayWith([Match.objectLike({ Value: 'global-app' })])),
    });
    template.hasResourceProperties('AWS::EC2::VPC', {
      Tags: Match.not(Match.arrayWith([Match.objectLike({ Value: 'cc00000' })])),
    });
  });

  it('still applies global tags for keys the resource does not define', () => {
    const app = new cdk.App();
    const stack = new cdk.Stack(app, 'PrecedenceDefaultsStack');

    new ec2.CfnVPC(stack, 'Vpc', {
      cidrBlock: '10.0.0.0/16',
      tags: [{ key: 'example:application', value: 'local-app' }],
    });

    addAcceleratorTags(stack, 'aws', [{ key: 'example:cost-centre', value: 'cc00000' }], 'AWSAccelerator');

    const template = Template.fromStack(stack);
    template.hasResourceProperties('AWS::EC2::VPC', {
      Tags: Match.arrayWith([
        Match.objectLike({ Key: 'Accelerator', Value: 'AWSAccelerator' }),
        Match.objectLike({ Key: 'example:application', Value: 'local-app' }),
        Match.objectLike({ Key: 'example:cost-centre', Value: 'cc00000' }),
      ]),
    });
  });
});

describe('global Accelerator tag override', () => {
  const handlerDir = path.join(__dirname, 'handler-accelerator-override');

  beforeAll(() => {
    fs.mkdirSync(handlerDir, { recursive: true });
    fs.writeFileSync(path.join(handlerDir, 'index.js'), 'exports.handler = async () => ({});');
  });

  afterAll(() => {
    fs.rmSync(handlerDir, { recursive: true, force: true });
  });

  it('applies the global Accelerator tag value instead of the prefix on CfnResources', () => {
    const app = new cdk.App();
    const stack = new cdk.Stack(app, 'AcceleratorOverrideStack');

    new s3.Bucket(stack, 'Bucket');
    new ec2.CfnVPC(stack, 'Vpc', {
      cidrBlock: '10.0.0.0/16',
      tags: [{ key: 'Accelerator', value: 'resource-value' }],
    });

    addAcceleratorTags(stack, 'aws', [{ key: 'Accelerator', value: 'my-custom-value' }], 'AWSAccelerator');

    const template = Template.fromStack(stack);
    template.hasResourceProperties('AWS::S3::Bucket', {
      Tags: Match.arrayWith([Match.objectLike({ Key: 'Accelerator', Value: 'my-custom-value' })]),
    });
    // A resource-level Accelerator tag does not override the global value.
    template.hasResourceProperties('AWS::EC2::VPC', {
      Tags: Match.arrayWith([Match.objectLike({ Key: 'Accelerator', Value: 'my-custom-value' })]),
    });
    template.hasResourceProperties('AWS::EC2::VPC', {
      Tags: Match.not(Match.arrayWith([Match.objectLike({ Value: 'resource-value' })])),
    });
  });

  it('keeps Accel-P on the prefix for SecurityGroups', () => {
    const app = new cdk.App();
    const stack = new cdk.Stack(app, 'AcceleratorOverrideSgStack');

    const vpc = new ec2.Vpc(stack, 'Vpc', { natGateways: 0 });
    new ec2.SecurityGroup(stack, 'Sg', { vpc });

    addAcceleratorTags(stack, 'aws', [{ key: 'Accelerator', value: 'my-custom-value' }], 'AWSAccelerator');

    const template = Template.fromStack(stack);
    template.hasResourceProperties('AWS::EC2::SecurityGroup', {
      Tags: Match.arrayWith([
        Match.objectLike({ Key: 'Accel-P', Value: 'AWSAccelerator' }),
        Match.objectLike({ Key: 'Accelerator', Value: 'my-custom-value' }),
      ]),
    });
  });

  it('applies the global Accelerator tag value on CustomResourceProvider Lambda and Role', () => {
    const app = new cdk.App();
    const stack = new cdk.Stack(app, 'AcceleratorOverrideCrpStack');

    cdk.CustomResourceProvider.getOrCreateProvider(stack, 'Custom::TestResource', {
      codeDirectory: handlerDir,
      runtime: cdk.CustomResourceProviderRuntime.NODEJS_22_X,
    });

    addAcceleratorTags(stack, 'aws', [{ key: 'Accelerator', value: 'my-custom-value' }], 'AWSAccelerator');

    const template = Template.fromStack(stack);
    for (const resourceType of ['AWS::Lambda::Function', 'AWS::IAM::Role']) {
      template.hasResourceProperties(resourceType, {
        Tags: Match.arrayWith([Match.objectLike({ Key: 'Accelerator', Value: 'my-custom-value' })]),
      });
      template.hasResourceProperties(resourceType, {
        Tags: Match.not(Match.arrayWith([Match.objectLike({ Key: 'Accelerator', Value: 'AWSAccelerator' })])),
      });
    }
  });

  it('applies the global Accelerator tag value on Custom::SsmPutParameterValue parameters', () => {
    const app = new cdk.App();
    const stack = new cdk.Stack(app, 'AcceleratorOverrideSsmStack');

    new cdk.CfnResource(stack, 'SsmParam', {
      type: 'Custom::SsmPutParameterValue',
      properties: {
        ServiceToken: 'arn:aws:lambda:us-east-1:123456789012:function:test',
        parameters: [{ name: '/test/param1', value: 'value1' }],
      },
    });

    addAcceleratorTags(stack, 'aws', [{ key: 'Accelerator', value: 'my-custom-value' }], 'AWSAccelerator');

    const template = Template.fromStack(stack);
    template.hasResourceProperties('Custom::SsmPutParameterValue', {
      parameters: [Match.objectLike({ tags: Match.objectLike({ Accelerator: 'my-custom-value' }) })],
    });
  });

  it('applies the global Accelerator tag value on every stack sharing the same global tags array', () => {
    // stack-utils passes the same globalConfig.tags array to every addAcceleratorTags call.
    const globalTags = [{ key: 'Accelerator', value: 'my-custom-value' }];
    const app = new cdk.App();
    const stacks = [new cdk.Stack(app, 'SharedTagsStackA'), new cdk.Stack(app, 'SharedTagsStackB')];

    for (const stack of stacks) {
      new s3.Bucket(stack, 'Bucket');
      addAcceleratorTags(stack, 'aws', globalTags, 'AWSAccelerator');
    }

    for (const stack of stacks) {
      Template.fromStack(stack).hasResourceProperties('AWS::S3::Bucket', {
        Tags: Match.arrayWith([Match.objectLike({ Key: 'Accelerator', Value: 'my-custom-value' })]),
      });
    }
  });

  it('applies the prefix on every stack sharing a global tags array without an Accelerator tag', () => {
    const globalTags = [{ key: 'Env', value: 'Test' }];
    const app = new cdk.App();
    const stacks = [new cdk.Stack(app, 'SharedPrefixStackA'), new cdk.Stack(app, 'SharedPrefixStackB')];

    for (const stack of stacks) {
      new s3.Bucket(stack, 'Bucket');
      addAcceleratorTags(stack, 'aws', globalTags, 'AWSAccelerator');
    }

    for (const stack of stacks) {
      Template.fromStack(stack).hasResourceProperties('AWS::S3::Bucket', {
        Tags: Match.arrayWith([
          Match.objectLike({ Key: 'Accelerator', Value: 'AWSAccelerator' }),
          Match.objectLike({ Key: 'Env', Value: 'Test' }),
        ]),
      });
    }
  });
});

describe('SsmPutParameterValue tagging', () => {
  it('does not throw when tagging Custom::SsmPutParameterValue resource', () => {
    const app = new cdk.App();
    const stack = new cdk.Stack(app, 'SsmStack');

    new cdk.CfnResource(stack, 'SsmParam', {
      type: 'Custom::SsmPutParameterValue',
      properties: {
        ServiceToken: 'arn:aws:lambda:us-east-1:123456789012:function:test',
        parameters: [
          { name: '/test/param1', value: 'value1' },
          { name: '/test/param2', value: 'value2', tags: { ExistingTag: 'keep' } },
        ],
      },
    });

    // Should not throw and should still apply standard tags
    expect(() => addAcceleratorTags(stack, 'aws', [{ key: 'Env', value: 'Test' }], 'AWSAccelerator')).not.toThrow();

    const template = Template.fromStack(stack);
    template.hasResource('Custom::SsmPutParameterValue', {
      Properties: Match.objectLike({
        ServiceToken: Match.anyValue(),
      }),
    });
  });
});
